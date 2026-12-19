import { useEffect, useRef, useState } from 'react';
import { Menu, Moon, Sun } from 'lucide-react';
import { OrganizerOverview } from './components/OrganizerOverview.tsx';
import { ProgressBar } from './components/ProgressBar.tsx';
import { SidebarNav, STEP_ITEMS } from './components/SidebarNav.tsx';
import { StepCompetitionAnalysis } from './components/StepCompetitionAnalysis.tsx';
import { StepExecutionPlan } from './components/StepExecutionPlan.tsx';
import { StepImportBrief } from './components/StepImportBrief.tsx';
import { StepKanban } from './components/StepKanban.tsx';
import { StepSkillGap } from './components/StepSkillGap.tsx';
import { StepSubmissionGuardian } from './components/StepSubmissionGuardian.tsx';
import { StepTeamProfile } from './components/StepTeamProfile.tsx';
import { createDemoState, createEmptyState, restoreWorkspace, serializeWorkspace, updateWorkspaceAnalysis, updateWorkspaceMembers } from './utils/workspaceState.ts';
import { buildWorkspaceMarkdown } from './utils/workspaceMarkdown.ts';
import { fetchAiResult, type AiAction, type AiResults } from './utils/aiRequest.ts';
import type {
  AiTrace,
  AppStep,
  CompetitionAnalysis,
  ExecutionTask,
  SubmissionItem,
  TeamMember,
  TeamPilotWorkspaceState,
} from './types/teampilot.ts';
import {
  buildSubmissionChecklistFromAnalysis,
  computeSkillGapMatrix,
} from './utils/teampilotLogic.ts';

const STORAGE_KEY = 'hustly_teampilot_workspace_v1';
const THEME_STORAGE_KEY = 'hustly_teampilot_theme_v1';

type ThemeMode = 'light' | 'dark';

function loadInitialTheme(): ThemeMode {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function loadInitialState(): TeamPilotWorkspaceState {
  try {
    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    return restoreWorkspace(window.localStorage.getItem(STORAGE_KEY), autostart);
  } catch {
    return createEmptyState();
  }
}

export default function App() {
  const [state, setState] = useState<TeamPilotWorkspaceState>(loadInitialState);
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const previousStep = useRef(state.activeStep);

  const requestRef = useRef<AbortController | null>(null);
  const [pendingAction, setPendingAction] = useState<AiAction | null>(null);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [skillGapError, setSkillGapError] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [importVersion, setImportVersion] = useState(0);

  // Persist workspace to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, serializeWorkspace(state));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [state]);

  // Sync theme mode with <html> class and localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors cleanly
    }
  }, [theme]);

  const stepIndex = STEP_ITEMS.findIndex(({ id }) => id === state.activeStep);
  const stepCount = STEP_ITEMS.length;
  const syntheticLabel = state.isDemoMode ? 'Dữ liệu giả lập' :
    state.members.some((member) => member.isSynthetic) ? 'Có thành viên giả lập' : null;

  useEffect(() => {
    if (previousStep.current === state.activeStep) return;
    previousStep.current = state.activeStep;
    mainRef.current?.querySelector('h1')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [state.activeStep]);

  const cancelAiRequest = () => {
    requestRef.current?.abort();
    requestRef.current = null;
    setPendingAction(null);
  };

  const selectStep = (step: AppStep) => {
    if (step === state.activeStep) return;
    cancelAiRequest();
    setState((prev) => ({ ...prev, activeStep: step }));
  };

  const clearWorkspaceInputs = () => {
    cancelAiRequest();
    setBriefError(null);
    setSkillGapError(null);
    setPlanError(null);
    setPdfBase64(null);
    setImportVersion((version) => version + 1);
  };

  const handleLoadDemo = (step: AppStep = 'analysis') => {
    clearWorkspaceInputs();
    setState(createDemoState(step));
  };

  const handleResetDemo = () => {
    clearWorkspaceInputs();
    const url = new URL(window.location.href);
    if (url.searchParams.has('autostart')) {
      url.searchParams.delete('autostart');
      window.history.replaceState(null, '', url);
    }
    setState(createEmptyState());
  };

  const runAiRequest = async <Key extends Exclude<keyof AiResults, 'profile'>,>(
    action: Exclude<AiAction, 'extract-skills'>,
    body: object,
    key: Key,
    showError: (message: string | null) => void,
    applyResult: (result: AiResults[Key], trace?: AiTrace) => void,
  ) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setPendingAction(action);
    showError(null);

    try {
      const response = await fetchAiResult(action, body, key, controller.signal);
      if (controller.signal.aborted) return;
      if ('error' in response) {
        if (response.trace) setState((prev) => ({ ...prev, aiTraces: { ...prev.aiTraces, [key]: response.trace } }));
        showError(response.error);
        return;
      }
      applyResult(response.result, response.trace);
    } catch {
      if (!controller.signal.aborted) {
        showError('Không kết nối được với máy chủ. Vui lòng thử lại.');
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setPendingAction(null);
      }
    }
  };

  const handleAnalyzeBrief = () => runAiRequest(
    'analyze-brief',
    { briefText: state.rawBriefText, pdfBase64: pdfBase64 ?? undefined, fileName: state.uploadedFileName ?? undefined },
    'analysis',
    setBriefError,
    (analyzed, trace) => {
      const starterMembers: TeamMember[] =
        !state.isDemoMode && state.members.length > 0
          ? state.members
          : ['Kỹ thuật chính', 'Sản phẩm & Nội dung', 'Thiết kế & Kiểm thử'].map((preferredRole, index) => ({
              id: `mem-${index + 1}`,
              name: `Thành viên ${index + 1} (Mẫu)`,
              preferredRole,
              availableHoursPerDay: index === 0 ? 6 : 5,
              isSynthetic: true,
              skills: analyzed.requiredSkills.map(({ name }, skillIndex) => ({
                skillName: name,
                level: skillIndex === index ? 4 : 2,
              })),
            }));

      setSkillGapError(null);
      setPlanError(null);
      setState((prev) => ({
        ...prev,
        activeStep: 'analysis',
        isDemoMode: false,
        analysis: analyzed,
        members: starterMembers,
        skillGaps: computeSkillGapMatrix(analyzed.requiredSkills, starterMembers, analyzed.rubric),
        skillGapSource: 'computed',
        tasks: [],
        planSource: null,
        planNeedsReview: false,
        aiTraces: { analysis: trace },
        submissionChecklist: buildSubmissionChecklistFromAnalysis(analyzed, starterMembers),
        internalDeadline: analyzed.suggestedInternalDeadline,
      }));
    }
  );

  const handleAnalysisChange = (updated: CompetitionAnalysis) => {
    cancelAiRequest();
    setSkillGapError(null);
    setPlanError(null);
    setState((prev) => updateWorkspaceAnalysis(prev, updated));
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([buildWorkspaceMarkdown(state)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'teampilot-ke-hoach-va-checklist.md';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleMembersChange = (updatedMembers: TeamMember[]) => {
    cancelAiRequest();
    setSkillGapError(null);
    setPlanError(null);
    setState((prev) => updateWorkspaceMembers(prev, updatedMembers));
  };

  const handleRefreshSkillGapWithAi = () => {
    if (!state.analysis?.requiredSkills.length || !state.members.length) return;
    void runAiRequest('skill-gap', {
      analysis: state.analysis,
      members: state.members,
    }, 'skillGaps', setSkillGapError, (skillGaps, trace) => {
      setState((prev) => ({ ...prev, skillGaps, skillGapSource: 'ai', aiTraces: { ...prev.aiTraces, skillGaps: trace } }));
    });
  };

  const handleGeneratePlanWithAi = () => {
    if (!state.analysis || !state.members.some((member) => member.availableHoursPerDay > 0)) return;
    if (state.tasks.length && !window.confirm('Tạo lại kế hoạch sẽ thay toàn bộ công việc, chỉnh sửa và tiến độ Kanban hiện tại khi AI trả kết quả thành công. Tiếp tục?')) return;
    void runAiRequest('execution-plan', {
      analysis: { ...state.analysis, suggestedInternalDeadline: state.internalDeadline },
      members: state.members,
      skillGaps: state.skillGaps,
    }, 'tasks', setPlanError, (tasks, trace) => {
      setState((prev) => ({ ...prev, tasks, planSource: 'ai', planNeedsReview: false, aiTraces: { ...prev.aiTraces, tasks: trace } }));
    });
  };

  const handleProceedToPlan = () => {
    selectStep('plan');
    if (!state.tasks.length) handleGeneratePlanWithAi();
  };

  const handleTasksChange = (tasks: ExecutionTask[]) => {
    if (pendingAction === 'execution-plan') cancelAiRequest();
    setState((prev) => ({ ...prev, tasks }));
  };

  const handleConfirmConflict = (conflictId: string) => {
    if (pendingAction === 'execution-plan') cancelAiRequest();
    setState((prev) => {
      if (!prev.analysis) return prev;
      return {
        ...prev,
        analysis: {
          ...prev.analysis,
          conflicts: prev.analysis.conflicts.map((c) =>
            c.id === conflictId
              ? {
                  ...c,
                  confirmed: true,
                  chosenResolution: c.chosenResolution || c.suggestedResolution,
                }
              : c
          ),
        },
      };
    });
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <SidebarNav
        activeStep={state.activeStep}
        onSelectStep={selectStep}
        hasAnalysis={Boolean(state.analysis)}
        hasMembers={state.members.length > 0}
        hasTasks={state.tasks.length > 0}
        isDemoMode={state.isDemoMode}
        onResetDemo={handleResetDemo}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 px-3 py-1.5 sm:gap-x-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Mở thanh điều hướng"
              aria-controls="mobile-navigation"
              aria-expanded={mobileNavOpen}
              className="rounded-lg p-3 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={state.analysis?.competitionName}>
              {state.analysis?.competitionName || 'TeamPilot'}
            </span>
            {syntheticLabel && (
              <span className="shrink-0 rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                {syntheticLabel}
              </span>
            )}
            {stepIndex >= 0 && (
              <div className="order-last flex w-full items-center gap-2 px-1 pb-1 sm:order-none sm:w-auto sm:p-0">
                <span className="text-xs font-semibold tabular-nums sm:text-sm" aria-hidden="true">Bước {stepIndex + 1}/{stepCount}</span>
                <ProgressBar
                  ariaLabel="Vị trí trong quy trình"
                  ariaValueText={`Bước ${stepIndex + 1} trên ${stepCount}`}
                  className="h-2 min-w-0 flex-1 sm:w-24 sm:flex-none"
                  value={stepIndex + 1}
                  max={stepCount}
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label="Chế độ tối"
              aria-pressed={theme === 'dark'}
              className="shrink-0 rounded-lg p-3 text-slate-600 hover:bg-slate-100 dark:text-amber-300 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}
            </button>
          </div>
        </header>

        <main ref={mainRef} className="mx-auto w-full max-w-7xl flex-1 p-4 wrap-anywhere sm:p-6 lg:p-8">
          {state.planNeedsReview && state.tasks.length > 0 && ['team', 'skillgap', 'plan', 'kanban'].includes(state.activeStep) && (
            <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
              <span>Hồ sơ đội đã thay đổi. Hãy rà soát phân công hiện tại hoặc tạo lại kế hoạch bằng AI.</span>
              {state.activeStep === 'plan' ? (
                <button type="button" className="action-secondary" onClick={() => setState((prev) => ({ ...prev, planNeedsReview: false }))}>
                  Đã rà soát phân công
                </button>
              ) : (
                <button type="button" className="action-secondary" onClick={() => selectStep('plan')}>
                  Rà soát phân công
                </button>
              )}
            </div>
          )}
          {state.activeStep === 'import' && (
            <StepImportBrief
              key={importVersion}
              rawBriefText={state.rawBriefText}
              uploadedFileName={state.uploadedFileName}
              pdfBase64={pdfBase64}
              onChangeBriefText={(text) => {
                setBriefError(null);
                setState((prev) => ({ ...prev, rawBriefText: text }));
              }}
              onChangeUploadedFile={(fileName, base64) => {
                setBriefError(null);
                setPdfBase64(base64);
                setState((prev) => ({ ...prev, uploadedFileName: fileName }));
              }}
              isAnalyzing={pendingAction === 'analyze-brief'}
              errorMessage={briefError}
              trace={state.aiTraces.analysis?.finalProvider === null ? state.aiTraces.analysis : undefined}
              onAnalyzeWithAi={handleAnalyzeBrief}
              onLoadDemo={() => handleLoadDemo()}
            />
          )}

          {state.activeStep === 'analysis' && state.analysis && (
            <StepCompetitionAnalysis
              analysis={state.analysis}
              trace={state.aiTraces.analysis}
              onChangeAnalysis={handleAnalysisChange}
              onConfirmConflict={handleConfirmConflict}
              onBackStep={() => selectStep('import')}
              onNextStep={() => selectStep('team')}
            />
          )}

          {state.activeStep === 'team' && state.analysis && (
            <StepTeamProfile
              members={state.members}
              requiredSkills={state.analysis.requiredSkills}
              planningDays={state.analysis.planningDays}
              onChangeMembers={handleMembersChange}
              onBackStep={() => selectStep('analysis')}
              onRunSkillGap={() => selectStep('skillgap')}
            />
          )}

          {state.activeStep === 'skillgap' && state.analysis && (
            <StepSkillGap
              analysis={state.analysis}
              skillGaps={state.skillGaps}
              members={state.members}
              skillGapSource={state.skillGapSource}
              isLoadingAi={pendingAction === 'skill-gap'}
              aiError={skillGapError}
              trace={state.aiTraces.skillGaps}
              hasTasks={state.tasks.length > 0}
              onFallbackToDemo={state.isDemoMode ? undefined : () => handleLoadDemo('skillgap')}
              onRefreshWithAi={handleRefreshSkillGapWithAi}
              onGeneratePlan={handleProceedToPlan}
              onEditAnalysis={() => selectStep('analysis')}
              onEditTeam={() => selectStep('team')}
            />
          )}

          {state.activeStep === 'plan' && state.analysis && (
            <StepExecutionPlan
              tasks={state.tasks}
              members={state.members}
              planningDays={state.analysis.planningDays}
              rubric={state.analysis.rubric}
              planSource={state.planSource}
              isGeneratingAi={pendingAction === 'execution-plan'}
              aiError={planError}
              trace={state.aiTraces.tasks}
              onFallbackToDemo={state.isDemoMode ? undefined : () => handleLoadDemo('plan')}
              onChangeTasks={handleTasksChange}
              onRegenerateWithAi={handleGeneratePlanWithAi}
              onBackStep={() => selectStep('skillgap')}
              onNextStep={() => selectStep('kanban')}
              onEditTeam={() => selectStep('team')}
            />
          )}

          {state.activeStep === 'kanban' && state.analysis && (
            <StepKanban
              tasks={state.tasks}
              members={state.members}
              planningDays={state.analysis.planningDays}
              onChangeTasks={handleTasksChange}
              onBackStep={() => selectStep('plan')}
              onNextStep={() => selectStep('submission')}
            />
          )}

          {state.activeStep === 'submission' && state.analysis && (
            <StepSubmissionGuardian
              analysis={state.analysis}
              members={state.members}
              checklist={state.submissionChecklist}
              internalDeadline={state.internalDeadline}
              onDownloadMarkdown={handleDownloadMarkdown}
              onChangeChecklist={(submissionChecklist: SubmissionItem[]) =>
                setState((prev) => ({ ...prev, submissionChecklist }))
              }
              onChangeInternalDeadline={(internalDeadline: string) => {
                if (pendingAction === 'execution-plan') cancelAiRequest();
                setState((prev) => ({ ...prev, internalDeadline }));
              }}
              onConfirmConflict={handleConfirmConflict}
              onBackStep={() => selectStep('kanban')}
            />
          )}

          {state.activeStep === 'organizer' && (
            <OrganizerOverview />
          )}
        </main>
      </div>
    </div>
  );
}
