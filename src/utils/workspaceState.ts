import {
  DEMO_ANALYSIS,
  DEMO_BRIEF_TEXT,
  DEMO_SKILL_GAPS,
  DEMO_SUBMISSION_CHECKLIST,
  DEMO_TASKS,
  DEMO_TEAM_MEMBERS,
} from '../data/demoHackHustly.ts';
import type { AppStep, CompetitionAnalysis, TeamMember, TeamPilotWorkspaceState } from '../types/teampilot.ts';
import {
  buildSubmissionChecklistFromAnalysis,
  computeSkillGapMatrix,
  getLinkedRubric,
  isDeadlineConflict,
  normalizeRubricWeights,
  reconcileTaskAssignments,
  suggestInternalDeadline,
} from './teampilotLogic.ts';
import { isAiTrace, isCompetitionAnalysis, isExecutionTask, isList, isRecord, isSkillGapEntry, isSubmissionItem, isTeamMember, isUniqueRows } from './teampilotValidation.ts';

const WORKSPACE_STEPS: AppStep[] = ['import', 'analysis', 'team', 'skillgap', 'plan', 'kanban', 'submission', 'organizer'];

export function createEmptyState(): TeamPilotWorkspaceState {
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
    planNeedsReview: false,
    aiTraces: {},
    submissionChecklist: [],
    internalDeadline: '',
    lastSavedAt: null,
  };
}

export function createDemoState(targetStep: AppStep = 'analysis'): TeamPilotWorkspaceState {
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
    planNeedsReview: false,
    aiTraces: {},
    submissionChecklist: structuredClone(DEMO_SUBMISSION_CHECKLIST),
    internalDeadline: DEMO_ANALYSIS.suggestedInternalDeadline,
    lastSavedAt: new Date().toISOString(),
  };
}

export function updateWorkspaceMembers(prev: TeamPilotWorkspaceState, updatedMembers: TeamMember[]): TeamPilotWorkspaceState {
  if (!prev.analysis) return prev;
  return {
    ...prev,
    members: updatedMembers,
    planNeedsReview: prev.tasks.length > 0,
    skillGaps: computeSkillGapMatrix(prev.analysis.requiredSkills, updatedMembers, prev.analysis.rubric),
    skillGapSource: 'computed',
    aiTraces: { ...prev.aiTraces, skillGaps: undefined },
    tasks: reconcileTaskAssignments(prev.tasks, updatedMembers),
    submissionChecklist: prev.submissionChecklist.map((item) => ({
      ...item,
      ownerMemberId: updatedMembers.find((member) => member.id === item.ownerMemberId)?.id ?? '',
    })),
  };
}

export function updateWorkspaceAnalysis(state: TeamPilotWorkspaceState, updated: CompetitionAnalysis): TeamPilotWorkspaceState {
  const previous = state.analysis;
  if (!previous) return state;
  const rubricChanged = updated.rubric !== previous.rubric;
  const gapsChanged = rubricChanged || updated.requiredSkills !== previous.requiredSkills;
  const deadlinesChanged = updated.deadlines.length !== previous.deadlines.length ||
    updated.deadlines.some((item, index) => {
      const prior = previous.deadlines[index];
      return item.id !== prior.id || item.datetime !== prior.datetime || item.isConflict !== prior.isConflict;
    });
  const conflictChanged = deadlinesChanged && previous.deadlines.some((item) => {
    if (!item.isConflict) return false;
    const current = updated.deadlines.find(({ id }) => id === item.id);
    return !current?.isConflict || current.datetime !== item.datetime;
  });
  const lostFlaggedDeadlines = conflictChanged && !updated.deadlines.some(({ isConflict }) => isConflict);
  const followSuggestion = deadlinesChanged && (state.internalDeadline === previous.suggestedInternalDeadline ||
    state.internalDeadline === suggestInternalDeadline(previous));
  const analysis = {
    ...updated,
    conflicts: conflictChanged
      ? updated.conflicts.map((conflict) => isDeadlineConflict(conflict)
        ? { ...conflict, confirmed: false, chosenResolution: undefined }
        : conflict)
      : updated.conflicts,
  };
  if (deadlinesChanged) {
    analysis.suggestedInternalDeadline = suggestInternalDeadline({
      ...analysis,
      suggestedInternalDeadline: lostFlaggedDeadlines || analysis.deadlines.length <= 1 ? '' : analysis.suggestedInternalDeadline,
    });
  }

  return {
    ...state,
    analysis,
    internalDeadline: followSuggestion ? analysis.suggestedInternalDeadline : state.internalDeadline,
    skillGaps: gapsChanged
      ? computeSkillGapMatrix(analysis.requiredSkills, state.members, analysis.rubric)
      : state.skillGaps,
    skillGapSource: gapsChanged ? 'computed' : state.skillGapSource,
    aiTraces: gapsChanged ? { ...state.aiTraces, skillGaps: undefined } : state.aiTraces,
    tasks: rubricChanged ? state.tasks.map((task) => {
      const ids = task.linkedRubricId ? [task.linkedRubricId] : [];
      const [oldCriterion] = getLinkedRubric(ids, [task.linkedRubricName], previous.rubric);
      if (!oldCriterion) return task;
      const criterion = analysis.rubric.find(({ id }) => id === oldCriterion.id);
      return {
        ...task,
        linkedRubricId: criterion?.id ?? '',
        linkedRubricName: criterion?.name ?? 'Chung',
        linkedRubricWeight: criterion?.weight ?? 0,
      };
    }) : state.tasks,
    submissionChecklist: analysis.deliverables !== previous.deliverables || analysis.rules !== previous.rules
      ? buildSubmissionChecklistFromAnalysis(analysis, state.members, state.submissionChecklist, previous.deliverables)
      : state.submissionChecklist,
  };
}

export function restoreWorkspace(raw: string | null, autostart: boolean): TeamPilotWorkspaceState {
  if (!raw) return autostart ? createDemoState() : createEmptyState();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return createEmptyState();
    const aiTraces: TeamPilotWorkspaceState['aiTraces'] = {};
    if (isRecord(parsed.aiTraces)) {
      for (const key of ['analysis', 'skillGaps', 'tasks'] as const) {
        const trace = parsed.aiTraces[key];
        if (isAiTrace(trace)) aiTraces[key] = trace;
      }
    }
    const saved = { ...createEmptyState(), ...parsed, aiTraces };
    if (!isSavedWorkspace(saved) || (!saved.analysis && saved.activeStep !== 'import' && saved.activeStep !== 'organizer')) {
      return createEmptyState();
    }
    let activeStep = saved.activeStep;
    if (activeStep === 'kanban' && !saved.tasks.length) activeStep = 'plan';
    if ((activeStep === 'plan' || activeStep === 'skillgap') && !saved.members.length) activeStep = 'team';
    const restored: TeamPilotWorkspaceState = {
      ...saved,
      activeStep,
      uploadedFileName: null,
      tasks: reconcileTaskAssignments(saved.tasks, saved.members),
      submissionChecklist: saved.analysis
        ? buildSubmissionChecklistFromAnalysis(saved.analysis, saved.members, saved.submissionChecklist)
        : saved.submissionChecklist,
    };
    if (parsed.rubricUnit !== 'percent' && saved.analysis?.dataSourceLabel === 'ai') {
      const rubric = normalizeRubricWeights(saved.analysis.rubric);
      if (rubric.some((item, index) => item.weight !== saved.analysis!.rubric[index].weight)) {
        return updateWorkspaceAnalysis(restored, { ...saved.analysis, rubric });
      }
    }
    return restored;
  } catch {
    return createEmptyState();
  }
}

function isSavedWorkspace(value: unknown): value is TeamPilotWorkspaceState {
  return isRecord(value) && WORKSPACE_STEPS.some((step) => step === value.activeStep) &&
    typeof value.isDemoMode === 'boolean' && typeof value.rawBriefText === 'string' &&
    (value.uploadedFileName === null || typeof value.uploadedFileName === 'string') &&
    (value.analysis === null || isCompetitionAnalysis(value.analysis)) &&
    isUniqueRows(value.members, isTeamMember) && isUniqueRows(value.tasks, isExecutionTask) &&
    isList(value.skillGaps, isSkillGapEntry) && isUniqueRows(value.submissionChecklist, isSubmissionItem) &&
    (value.skillGapSource === null || value.skillGapSource === 'ai' || value.skillGapSource === 'demo' || value.skillGapSource === 'computed') &&
    (value.planSource === null || value.planSource === 'ai' || value.planSource === 'demo') &&
    typeof value.planNeedsReview === 'boolean' &&
    typeof value.internalDeadline === 'string' && (value.lastSavedAt === null || typeof value.lastSavedAt === 'string');
}

export function serializeWorkspace(state: TeamPilotWorkspaceState): string {
  return JSON.stringify({
    ...state,
    rubricUnit: 'percent',
    uploadedFileName: null,
    lastSavedAt: new Date().toISOString(),
  });
}
