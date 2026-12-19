export type AppStep =
  | 'import'
  | 'analysis'
  | 'team'
  | 'skillgap'
  | 'plan'
  | 'kanban'
  | 'submission'
  | 'organizer';

export interface RubricCriterion {
  id: string;
  name: string;
  weight: number;
  description: string;
  sourceQuote?: string;
  sourcePage?: number;
}

export interface DeliverableItem {
  id: string;
  title: string;
  requirement: string;
  optional?: boolean;
  sourceQuote?: string;
  sourcePage?: number;
}

export interface DeadlineItem {
  id: string;
  label: string;
  datetime: string;
  source: string;
  sourceQuote?: string;
  sourcePage?: number;
  isConflict?: boolean;
}

export interface RequiredSkill {
  id: string;
  name: string;
  requiredLevel: number; // 1 to 5
  linkedRubricIds: string[];
  linkedRubricNames: string[];
  importance: string;
  sourceQuote?: string;
  sourcePage?: number;
}

export interface BriefConflict {
  id: string;
  field: string;
  description: string;
  sourceA: string;
  sourceB: string;
  suggestedResolution: string;
  confirmed: boolean;
  chosenResolution?: string;
}

export interface CompetitionAnalysis {
  competitionName: string;
  track: string;
  objectives: string[];
  objectiveSourceQuotes?: string[];
  objectiveSourcePages?: (number | null)[];
  deliverables: DeliverableItem[];
  rules: string[];
  ruleSourceQuotes?: string[];
  ruleSourcePages?: (number | null)[];
  rubric: RubricCriterion[];
  deadlines: DeadlineItem[];
  requiredSkills: RequiredSkill[];
  conflicts: BriefConflict[];
  planningDays: number;
  suggestedInternalDeadline: string;
  dataSourceLabel: 'ai' | 'demo' | 'manual';
  analyzedAt?: string;
}

export interface MemberSkill {
  skillName: string;
  level: number; // 1 to 5
}

export interface ExtractedSkill extends MemberSkill {
  evidence: string;
}

export interface ExtractedSkillProfile {
  name?: string;
  preferredRole?: string;
  availableHoursPerDay?: number;
  skills: ExtractedSkill[];
}

export interface TeamMember {
  id: string;
  name: string;
  preferredRole: string;
  goal?: string;
  availableHoursPerDay: number;
  skills: MemberSkill[];
  isSynthetic?: boolean;
}

export type SkillGapStatus = 'Đủ' | 'Mỏng' | 'Thiếu';

export interface SkillGapEntry {
  skillId: string;
  skillName: string;
  requiredLevel: number;
  bestTeamLevel: number;
  bestMemberId: string | null;
  bestMemberName: string | null;
  holders: Array<{
    memberId: string;
    memberName: string;
    level: number;
  }>;
  status: SkillGapStatus;
  linkedRubricNames: string[];
  rubricPointsAtRisk: number;
  explanation: string;
  suggestedAction: string;
  coverSuggestion: {
    memberId: string | null;
    memberName: string | null;
    extraHoursNeeded: number;
    note: string;
  };
  recommendTeamMatching: boolean;
}

export type TaskStatus = 'todo' | 'doing' | 'done';

export interface AssignmentReason {
  skillMatch: string;
  availableHoursNote: string;
  workloadNote: string;
  summary: string;
}

export interface ExecutionTask {
  id: string;
  title: string;
  description: string;
  assigneeId: string;
  backupAssigneeId: string;
  effortHours: number;
  milestone: string;
  dependencies: string[];
  acceptanceCriteria: string[];
  linkedRubricId: string;
  linkedRubricName: string;
  linkedRubricWeight: number;
  requiredSkillName: string;
  requiredSkillLevel: number;
  assignmentReason: AssignmentReason;
  assignmentChangedManually?: boolean;
  status: TaskStatus;
}

export type ChecklistStatus = 'Missing' | 'User-confirmed' | 'Not verified';

export interface SubmissionItem {
  id: string;
  deliverableTitle: string;
  requirement: string;
  optional?: boolean;
  status: ChecklistStatus;
  evidenceUrlOrNote: string;
  ownerMemberId: string;
  warningNote?: string;
}

export interface MemberWorkloadSummary {
  memberId: string;
  memberName: string;
  assignedHours: number;
  capacityHours: number;
  utilizationPercent: number;
  isOverloaded: boolean;
  taskCount: number;
}

export interface TaskReassignmentWarning {
  isOverloaded: boolean;
  isSkillMismatch: boolean;
  assigneeAssignedHours: number;
  assigneeCapacityHours: number;
  memberSkillLevel: number;
  requiredSkillLevel: number;
  messages: string[];
}

export type AiProvider = '9router' | 'Gemini' | 'DeepSeek' | 'OpenRouter' | 'Groq';

export interface AiTraceStep {
  provider: AiProvider;
  model: string;
  keyIndex?: number;
  status: number | 'network_error' | 'timeout';
  latencyMs: number;
  jsonFallback: boolean;
  outcome: 'ok' | 'http_error' | 'empty' | 'network_error';
}

export interface AiTrace {
  steps: AiTraceStep[];
  totalMs: number;
  finalProvider: AiProvider | null;
  finalModel: string | null;
  attempts: { attempt: 1 | 2; validation: 'passed' | 'failed' }[];
  usedFallback: boolean;
}

export interface TeamPilotWorkspaceState {
  activeStep: AppStep;
  isDemoMode: boolean;
  rawBriefText: string;
  uploadedFileName: string | null;
  analysis: CompetitionAnalysis | null;
  members: TeamMember[];
  skillGaps: SkillGapEntry[];
  skillGapSource: 'ai' | 'demo' | 'computed' | null;
  tasks: ExecutionTask[];
  planSource: 'ai' | 'demo' | null;
  planNeedsReview: boolean;
  aiTraces: Partial<Record<'analysis' | 'skillGaps' | 'tasks', AiTrace>>;
  submissionChecklist: SubmissionItem[];
  internalDeadline: string;
  lastSavedAt: string | null;
}
