import {
  DEMO_ANALYSIS,
  DEMO_BRIEF_TEXT,
  DEMO_SKILL_GAPS,
  DEMO_SUBMISSION_CHECKLIST,
  DEMO_TASKS,
  DEMO_TEAM_MEMBERS,
} from '../data/demoHackHustly.ts';
import type { AppStep, TeamPilotWorkspaceState } from '../types/teampilot.ts';
import { reconcileTaskAssignments } from './teampilotLogic.ts';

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
    return {
      ...saved,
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
