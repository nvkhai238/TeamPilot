import { useEffect, useMemo, useState } from 'react';
import { Menu, Moon, Play, Sun } from 'lucide-react';
import { OrganizerOverview } from './components/OrganizerOverview.tsx';
import { SidebarNav } from './components/SidebarNav.tsx';
import { StepCompetitionAnalysis } from './components/StepCompetitionAnalysis.tsx';
import { StepExecutionPlan } from './components/StepExecutionPlan.tsx';
import { StepImportBrief } from './components/StepImportBrief.tsx';
import { StepKanban } from './components/StepKanban.tsx';
import { StepSkillGap } from './components/StepSkillGap.tsx';
import { StepSubmissionGuardian } from './components/StepSubmissionGuardian.tsx';
import { StepTeamProfile } from './components/StepTeamProfile.tsx';
import {
  DEMO_ANALYSIS,
  DEMO_BRIEF_TEXT,
  DEMO_SKILL_GAPS,
  DEMO_SUBMISSION_CHECKLIST,
  DEMO_TASKS,
  DEMO_TEAM_MEMBERS,
} from './data/demoHackHustly.ts';
import type {
  AppStep,
  CompetitionAnalysis,
  ExecutionTask,
  SkillGapEntry,
  SubmissionItem,
  TeamMember,
  TeamPilotWorkspaceState,
} from './types/teampilot.ts';
import {
  buildSubmissionChecklistFromAnalysis,
  computeKanbanProgress,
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

const STEP_TITLES: Record<AppStep, string> = {
  import: '01. Nhập đề bài',
  analysis: '02. Phân tích đề & Rubric',
  team: '03. Hồ sơ đội',
  skillgap: '04. Skill Gap',
  plan: '05. Kế hoạch & Phân công',
  kanban: '06. Kanban tiến độ',
  submission: '07. Checklist nộp bài',
  organizer: 'Tổng quan BTC (Dữ liệu giả lập)',
};

function createEmptyState(): TeamPilotWorkspaceState {
  return {
    activeStep: 'import',
    isDemoMode: false,
    rawBriefText: '',
    uploadedFileName: null,
    analysis: null,
    members: [],
    skillGaps: [],
    skillGapSource: null,
    tasks: [],
    planSource: null,
    submissionChecklist: [],
    internalDeadline: '',
    lastSavedAt: null,
  };
}

function createDemoState(targetStep: AppStep = 'analysis'): TeamPilotWorkspaceState {
  return {
    activeStep: targetStep,
    isDemoMode: true,
    rawBriefText: DEMO_BRIEF_TEXT,
    uploadedFileName: null,
    analysis: structuredClone(DEMO_ANALYSIS),
    members: structuredClone(DEMO_TEAM_MEMBERS),
    skillGaps: structuredClone(DEMO_SKILL_GAPS),
    skillGapSource: 'demo',
    tasks: structuredClone(DEMO_TASKS),
    planSource: 'demo',
    submissionChecklist: structuredClone(DEMO_SUBMISSION_CHECKLIST),
    internalDeadline: DEMO_ANALYSIS.suggestedInternalDeadline,
    lastSavedAt: new Date().toISOString(),
  };
}

function loadInitialState(): TeamPilotWorkspaceState {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return createDemoState('analysis');
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<TeamPilotWorkspaceState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.activeStep) {
      return createEmptyState();
    }
    return {
      ...createEmptyState(),
      ...parsed,
    };
  } catch {
    return createEmptyState();
  }
}

export default function App() {
  const [state, setState] = useState<TeamPilotWorkspaceState>(loadInitialState);
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [isAnalyzingBrief, setIsAnalyzingBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  const [isAnalyzingSkillGap, setIsAnalyzingSkillGap] = useState(false);
  const [skillGapError, setSkillGapError] = useState<string | null>(null);

  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  // Persist workspace to localStorage
  useEffect(() => {
    try {
      const toSave: TeamPilotWorkspaceState = {
        ...state,
        lastSavedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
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

  const kanbanProgress = useMemo(() => computeKanbanProgress(state.tasks), [state.tasks]);

  const handleLoadDemo = () => {
    setBriefError(null);
    setSkillGapError(null);
    setPlanError(null);
    setPdfBase64(null);
    setState(createDemoState('analysis'));
  };

  const handleResetDemo = () => {
    setBriefError(null);
    setSkillGapError(null);
    setPlanError(null);
    setPdfBase64(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setState(createEmptyState());
  };

  const handleAnalyzeBrief = async () => {
    setBriefError(null);
    setIsAnalyzingBrief(true);
    try {
      const response = await fetch('/api/ai/analyze-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          briefText: state.rawBriefText,
          pdfBase64: pdfBase64 ?? undefined,
          fileName: state.uploadedFileName ?? undefined,
        }),
      });

      const payload = (await response.json()) as {
        analysis?: CompetitionAnalysis;
        error?: string;
      };

      if (!response.ok || !payload.analysis) {
        throw new Error(
          payload.error || 'Không thể phân tích đề bài lúc này. Vui lòng thử lại.'
        );
      }

      const analyzed = payload.analysis;
      const starterMembers: TeamMember[] =
        state.members.length > 0
          ? state.members
          : [
              {
                id: 'mem-1',
                name: 'Thành viên 1 (Mẫu)',
                preferredRole: 'Kỹ thuật chính',
                availableHoursPerDay: 6,
                isSynthetic: true,
                skills: analyzed.requiredSkills.map((s, idx) => ({
                  skillName: s.name,
                  level: idx === 0 ? 4 : 2,
                })),
              },
              {
                id: 'mem-2',
                name: 'Thành viên 2 (Mẫu)',
                preferredRole: 'Sản phẩm & Nội dung',
                availableHoursPerDay: 5,
                isSynthetic: true,
                skills: analyzed.requiredSkills.map((s, idx) => ({
                  skillName: s.name,
                  level: idx === 1 ? 4 : 2,
                })),
              },
              {
                id: 'mem-3',
                name: 'Thành viên 3 (Mẫu)',
                preferredRole: 'Thiết kế & Kiểm thử',
                availableHoursPerDay: 5,
                isSynthetic: true,
                skills: analyzed.requiredSkills.map((s, idx) => ({
                  skillName: s.name,
                  level: idx === 2 ? 4 : 2,
                })),
              },
            ];

      const matrix = computeSkillGapMatrix(
        analyzed.requiredSkills,
        starterMembers,
        analyzed.rubric
      );
      const checklist = buildSubmissionChecklistFromAnalysis(analyzed, starterMembers);

      setState((prev) => ({
        ...prev,
        activeStep: 'analysis',
        isDemoMode: false,
        analysis: analyzed,
        members: starterMembers,
        skillGaps: matrix,
        skillGapSource: 'computed',
        tasks: [],
        planSource: null,
        submissionChecklist: checklist,
        internalDeadline: analyzed.suggestedInternalDeadline,
      }));
    } catch (err) {
      setBriefError(
        err instanceof Error
          ? err.message
          : 'Lỗi kết nối máy chủ khi phân tích đề.'
      );
    } finally {
      setIsAnalyzingBrief(false);
    }
  };

  const handleAnalysisChange = (updated: CompetitionAnalysis) => {
    setState((prev) => {
      const nextGaps = computeSkillGapMatrix(
        updated.requiredSkills,
        prev.members,
        updated.rubric,
        prev.skillGaps
      );
      return {
        ...prev,
        analysis: updated,
        skillGaps: nextGaps,
      };
    });
  };

  const handleMembersChange = (updatedMembers: TeamMember[]) => {
    setState((prev) => {
      const nextGaps = prev.analysis
        ? computeSkillGapMatrix(
            prev.analysis.requiredSkills,
            updatedMembers,
            prev.analysis.rubric,
            prev.skillGaps
          )
        : prev.skillGaps;
      return {
        ...prev,
        members: updatedMembers,
        skillGaps: nextGaps,
      };
    });
  };

  const handleRunSkillGap = () => {
    if (!state.analysis) return;
    const matrix = computeSkillGapMatrix(
      state.analysis.requiredSkills,
      state.members,
      state.analysis.rubric,
      state.skillGaps
    );
    setState((prev) => ({
      ...prev,
      skillGaps: matrix,
      activeStep: 'skillgap',
    }));
  };

  const handleRefreshSkillGapWithAi = async () => {
    if (!state.analysis || state.members.length === 0) return;
    setSkillGapError(null);
    setIsAnalyzingSkillGap(true);
    try {
      const response = await fetch('/api/ai/skill-gap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysis: state.analysis,
          members: state.members,
        }),
      });
      const payload = (await response.json()) as {
        skillGaps?: SkillGapEntry[];
        error?: string;
      };
      if (!response.ok || !payload.skillGaps) {
        throw new Error(payload.error || 'Không thể phân tích Skill Gap bằng AI.');
      }
      setState((prev) => ({
        ...prev,
        skillGaps: payload.skillGaps!,
        skillGapSource: 'ai',
      }));
    } catch (err) {
      setSkillGapError(
        err instanceof Error ? err.message : 'Lỗi kết nối dịch vụ AI.'
      );
    } finally {
      setIsAnalyzingSkillGap(false);
    }
  };

  const handleGeneratePlanWithAi = async () => {
    if (!state.analysis || state.members.length === 0) return;
    setPlanError(null);
    setIsGeneratingPlan(true);
    try {
      const response = await fetch('/api/ai/execution-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysis: state.analysis,
          members: state.members,
          skillGaps: state.skillGaps,
        }),
      });
      const payload = (await response.json()) as {
        tasks?: ExecutionTask[];
        error?: string;
      };
      if (!response.ok || !payload.tasks) {
        throw new Error(payload.error || 'Không thể tạo kế hoạch bằng AI.');
      }
      setState((prev) => ({
        ...prev,
        tasks: payload.tasks!,
        planSource: 'ai',
        activeStep: 'plan',
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối dịch vụ AI.';
      setPlanError(msg);
      // If user had no tasks yet, still show plan view with error or keep on skillgap with error
      setSkillGapError(msg);
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const handleProceedToPlan = async () => {
    if (state.tasks.length > 0) {
      setState((prev) => ({ ...prev, activeStep: 'plan' }));
      return;
    }
    await handleGeneratePlanWithAi();
  };

  const handleConfirmConflict = (conflictId: string) => {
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
        onSelectStep={(step) => setState((prev) => ({ ...prev, activeStep: step }))}
        hasAnalysis={Boolean(state.analysis)}
        hasMembers={state.members.length > 0}
        hasSkillGaps={state.skillGaps.length > 0}
        hasTasks={state.tasks.length > 0}
        isDemoMode={state.isDemoMode}
        onResetDemo={handleResetDemo}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on left, concise unboxed status + theme toggle + primary CTA on right */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Mở thanh điều hướng"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden font-semibold text-slate-900 dark:text-slate-100 sm:inline whitespace-nowrap">
                {state.analysis?.competitionName || 'Không gian làm việc mới'}
              </span>
              <span className="hidden text-slate-300 dark:text-slate-600 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                {STEP_TITLES[state.activeStep]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {state.analysis && (
              <div className="hidden items-center gap-2 text-xs text-slate-500 dark:text-slate-400 md:flex whitespace-nowrap">
                {state.isDemoMode && <span>Dữ liệu giả lập</span>}
                {state.isDemoMode && state.tasks.length > 0 && (
                  <span aria-hidden="true">·</span>
                )}
                {state.tasks.length > 0 && (
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    Tiến độ {kanbanProgress.progressPercent}%
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
              aria-pressed={theme === 'dark'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span>Chế độ sáng</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-slate-600" />
                  <span>Chế độ tối</span>
                </>
              )}
            </button>

            {!state.isDemoMode && state.activeStep !== 'import' && (
              <button
                type="button"
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Thử demo HACK@HUSTLY</span>
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 p-4 sm:p-6 lg:p-8">
          {state.activeStep === 'import' && (
            <StepImportBrief
              rawBriefText={state.rawBriefText}
              uploadedFileName={state.uploadedFileName}
              pdfBase64={pdfBase64}
              onChangeBriefText={(text) =>
                setState((prev) => ({ ...prev, rawBriefText: text }))
              }
              onChangeUploadedFile={(fileName, base64) => {
                setPdfBase64(base64);
                setState((prev) => ({ ...prev, uploadedFileName: fileName }));
              }}
              isAnalyzing={isAnalyzingBrief}
              errorMessage={briefError}
              onAnalyzeWithAi={handleAnalyzeBrief}
              onLoadDemo={handleLoadDemo}
              onFallbackToDemo={handleLoadDemo}
            />
          )}

          {state.activeStep === 'analysis' && state.analysis && (
            <StepCompetitionAnalysis
              analysis={state.analysis}
              onChangeAnalysis={handleAnalysisChange}
              onNextStep={() => setState((prev) => ({ ...prev, activeStep: 'team' }))}
            />
          )}

          {state.activeStep === 'team' && state.analysis && (
            <StepTeamProfile
              members={state.members}
              requiredSkills={state.analysis.requiredSkills}
              planningDays={state.analysis.planningDays}
              isDemoMode={state.isDemoMode}
              onChangeMembers={handleMembersChange}
              onRunSkillGap={handleRunSkillGap}
            />
          )}

          {state.activeStep === 'skillgap' && state.analysis && (
            <StepSkillGap
              skillGaps={state.skillGaps}
              members={state.members}
              skillGapSource={state.skillGapSource}
              isLoadingAi={isAnalyzingSkillGap}
              aiError={skillGapError}
              onRefreshWithAi={handleRefreshSkillGapWithAi}
              onGeneratePlan={handleProceedToPlan}
              isGeneratingPlan={isGeneratingPlan}
            />
          )}

          {state.activeStep === 'plan' && state.analysis && (
            <StepExecutionPlan
              tasks={state.tasks}
              members={state.members}
              planningDays={state.analysis.planningDays}
              planSource={state.planSource}
              isGeneratingAi={isGeneratingPlan}
              aiError={planError}
              onChangeTasks={(tasks) => setState((prev) => ({ ...prev, tasks }))}
              onRegenerateWithAi={handleGeneratePlanWithAi}
              onNextStep={() => setState((prev) => ({ ...prev, activeStep: 'kanban' }))}
            />
          )}

          {state.activeStep === 'kanban' && state.analysis && (
            <StepKanban
              tasks={state.tasks}
              members={state.members}
              planningDays={state.analysis.planningDays}
              onChangeTasks={(tasks) => setState((prev) => ({ ...prev, tasks }))}
              onNextStep={() =>
                setState((prev) => ({ ...prev, activeStep: 'submission' }))
              }
            />
          )}

          {state.activeStep === 'submission' && state.analysis && (
            <StepSubmissionGuardian
              analysis={state.analysis}
              members={state.members}
              checklist={state.submissionChecklist}
              internalDeadline={state.internalDeadline}
              onChangeChecklist={(submissionChecklist: SubmissionItem[]) =>
                setState((prev) => ({ ...prev, submissionChecklist }))
              }
              onChangeInternalDeadline={(internalDeadline: string) =>
                setState((prev) => ({ ...prev, internalDeadline }))
              }
              onConfirmConflict={handleConfirmConflict}
            />
          )}

          {state.activeStep === 'organizer' && (
            <OrganizerOverview currentTeamProgress={kanbanProgress.progressPercent} />
          )}
        </main>
      </div>
    </div>
  );
}
