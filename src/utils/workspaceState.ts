import {
  DEMO_ANALYSIS,
  DEMO_BRIEF_TEXT,
  DEMO_SKILL_GAPS,
  DEMO_SUBMISSION_CHECKLIST,
  DEMO_TASKS,
  DEMO_TEAM_MEMBERS,
} from '../data/demoHackHustly.ts';
import type { AppStep, CompetitionAnalysis, TeamPilotWorkspaceState } from '../types/teampilot.ts';
import {
  buildSubmissionChecklistFromAnalysis,
  computeSkillGapMatrix,
  getLinkedRubric,
  reconcileTaskAssignments,
  suggestInternalDeadline,
} from './teampilotLogic.ts';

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
    submissionChecklist: structuredClone(DEMO_SUBMISSION_CHECKLIST),
    internalDeadline: DEMO_ANALYSIS.suggestedInternalDeadline,
    lastSavedAt: new Date().toISOString(),
  };
}

export function updateWorkspaceAnalysis(state: TeamPilotWorkspaceState, updated: CompetitionAnalysis): TeamPilotWorkspaceState {
  const previous = state.analysis;
  if (!previous) return state;
  const rubricChanged = updated.rubric !== previous.rubric;
  const gapsChanged = rubricChanged || updated.requiredSkills !== previous.requiredSkills;
  const deadlinesChanged = updated.deadlines !== previous.deadlines;
  const conflictChanged = deadlinesChanged && previous.deadlines.some((item) => {
    if (!item.isConflict) return false;
    const current = updated.deadlines.find(({ id }) => id === item.id);
    return !current || current.datetime !== item.datetime;
  });
  const lostFlaggedDeadlines = conflictChanged && !updated.deadlines.some(({ isConflict }) => isConflict);
  const followSuggestion = deadlinesChanged && (state.internalDeadline === previous.suggestedInternalDeadline ||
    state.internalDeadline === suggestInternalDeadline(previous));
  const analysis = {
    ...updated,
    suggestedInternalDeadline: lostFlaggedDeadlines ? '' : updated.suggestedInternalDeadline,
    conflicts: conflictChanged
      ? updated.conflicts.map((conflict) => ({ ...conflict, confirmed: false, chosenResolution: undefined }))
      : updated.conflicts,
  };

  return {
    ...state,
    analysis,
    internalDeadline: followSuggestion ? suggestInternalDeadline(analysis) : state.internalDeadline,
    skillGaps: gapsChanged
      ? computeSkillGapMatrix(analysis.requiredSkills, state.members, analysis.rubric)
      : state.skillGaps,
    skillGapSource: gapsChanged ? 'computed' : state.skillGapSource,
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
    submissionChecklist: analysis.deliverables !== previous.deliverables
      ? buildSubmissionChecklistFromAnalysis(analysis, state.members, state.submissionChecklist, previous.deliverables)
      : state.submissionChecklist,
  };
}

export function restoreWorkspace(raw: string | null, autostart: boolean): TeamPilotWorkspaceState {
  if (!raw) return autostart ? createDemoState() : createEmptyState();
  try {
    const saved = { ...createEmptyState(), ...JSON.parse(raw) } as TeamPilotWorkspaceState;
    if (!['import', 'analysis', 'team', 'skillgap', 'plan', 'kanban', 'submission', 'organizer'].includes(saved.activeStep) ||
      (!saved.analysis && saved.activeStep !== 'import' && saved.activeStep !== 'organizer') ||
      !Array.isArray(saved.members) || !Array.isArray(saved.tasks) ||
      !Array.isArray(saved.skillGaps) || !Array.isArray(saved.submissionChecklist)) {
      return createEmptyState();
    }
    let activeStep = saved.activeStep;
    if (activeStep === 'kanban' && !saved.tasks.length) activeStep = 'plan';
    if ((activeStep === 'plan' || activeStep === 'skillgap') && !saved.members.length) activeStep = 'team';
    return {
      ...saved,
      activeStep,
      uploadedFileName: null,
      tasks: reconcileTaskAssignments(saved.tasks, saved.members),
    };
  } catch {
    return createEmptyState();
  }
}

export function serializeWorkspace(state: TeamPilotWorkspaceState): string {
  return JSON.stringify({
    ...state,
    uploadedFileName: null,
    lastSavedAt: new Date().toISOString(),
  });
}
