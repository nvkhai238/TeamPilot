import type {
  AiProvider, AiTrace, AiTraceStep, AssignmentReason, BriefConflict, CompetitionAnalysis, DeadlineItem, DeliverableItem, ExecutionTask,
  ExtractedSkill, ExtractedSkillProfile, MemberSkill, RequiredSkill, RubricCriterion, SkillGapEntry, SubmissionItem, TeamMember,
} from '../types/teampilot.ts';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export function isList<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(check);
}

export function isNumberInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isAiProvider(value: unknown): value is AiProvider {
  return value === '9router' || value === 'Gemini' || value === 'DeepSeek' || value === 'OpenRouter' || value === 'Groq';
}

function isAiTraceStep(value: unknown): value is AiTraceStep {
  return isRecord(value) && isAiProvider(value.provider) && isText(value.model) &&
    (value.provider === 'Gemini' ? isNumberInRange(value.keyIndex, 1, Infinity) && Number.isInteger(value.keyIndex) : value.keyIndex === undefined) &&
    (value.status === 'network_error' || value.status === 'timeout' || (isNumberInRange(value.status, 100, 599) && Number.isInteger(value.status))) &&
    isNumberInRange(value.latencyMs, 0, Infinity) && typeof value.jsonFallback === 'boolean' &&
    (value.outcome === 'ok' || value.outcome === 'http_error' || value.outcome === 'empty' || value.outcome === 'network_error');
}

function isAiTraceAttempt(value: unknown): value is AiTrace['attempts'][number] {
  return isRecord(value) && (value.attempt === 1 || value.attempt === 2) &&
    (value.validation === 'passed' || value.validation === 'failed');
}

export function isAiTrace(value: unknown): value is AiTrace {
  return isRecord(value) && isList(value.steps, isAiTraceStep) && isNumberInRange(value.totalMs, 0, Infinity) &&
    (value.finalProvider === null ? value.finalModel === null : isAiProvider(value.finalProvider) && isText(value.finalModel)) &&
    isList(value.attempts, isAiTraceAttempt) && value.attempts.length <= 2 &&
    typeof value.usedFallback === 'boolean';
}

function isSkillLevel(value: unknown): value is number {
  return isNumberInRange(value, 1, 5) && Number.isInteger(value);
}

export function isUniqueRows<T extends { id: string }>(value: unknown, check: (row: unknown) => row is T): value is T[] {
  return isList(value, check) && new Set(value.map(({ id }) => id)).size === value.length;
}

function hasAlignedQuotes(quoteList: unknown, expected: number): boolean {
  return quoteList === undefined || (isList(quoteList, isString) && quoteList.length === expected);
}

function isSourcePage(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function sanitizeSourcePages(value: Record<string, unknown>, key: string, expected: number) {
  const pages = value[key];
  if (pages === undefined) return;
  if (!Array.isArray(pages) || pages.length !== expected) delete value[key];
  else value[key] = pages.map((page) => isSourcePage(page) ? page : null);
}

function isRubric(value: unknown): value is RubricCriterion {
  return isRecord(value) && isText(value.id) && typeof value.name === 'string' &&
    isNumberInRange(value.weight, 0, 100) && typeof value.description === 'string' &&
    (value.sourceQuote === undefined || typeof value.sourceQuote === 'string');
}

function isDeliverable(value: unknown): value is DeliverableItem {
  return isRecord(value) && isText(value.id) && typeof value.title === 'string' &&
    typeof value.requirement === 'string' && (value.optional === undefined || typeof value.optional === 'boolean') &&
    (value.sourceQuote === undefined || typeof value.sourceQuote === 'string');
}

function isDeadline(value: unknown): value is DeadlineItem {
  return isRecord(value) && isText(value.id) && typeof value.label === 'string' &&
    typeof value.datetime === 'string' && typeof value.source === 'string' &&
    (value.sourceQuote === undefined || typeof value.sourceQuote === 'string') &&
    (value.isConflict === undefined || typeof value.isConflict === 'boolean');
}

function isRequiredSkill(value: unknown): value is RequiredSkill {
  return isRecord(value) && isText(value.id) && typeof value.name === 'string' &&
    isSkillLevel(value.requiredLevel) && isList(value.linkedRubricIds, isText) &&
    isList(value.linkedRubricNames, isString) && typeof value.importance === 'string' &&
    (value.sourceQuote === undefined || typeof value.sourceQuote === 'string');
}

type ConflictDraft = Omit<BriefConflict, 'confirmed' | 'chosenResolution'>;

function isConflictDraft(value: unknown): value is ConflictDraft {
  return isRecord(value) && isText(value.id) && isText(value.field) &&
    typeof value.description === 'string' && typeof value.sourceA === 'string' &&
    typeof value.sourceB === 'string' && typeof value.suggestedResolution === 'string';
}

function isConflict(value: unknown): value is BriefConflict {
  return isRecord(value) && typeof value.confirmed === 'boolean' &&
    (value.chosenResolution === undefined || typeof value.chosenResolution === 'string') &&
    isConflictDraft(value);
}

type BriefDraft = Omit<CompetitionAnalysis, 'conflicts' | 'dataSourceLabel' | 'analyzedAt'> & {
  conflicts: ConflictDraft[];
};

export function isBriefDraft(value: unknown): value is BriefDraft {
  if (!(isRecord(value) && typeof value.competitionName === 'string' && typeof value.track === 'string' &&
    typeof value.suggestedInternalDeadline === 'string' && isNumberInRange(value.planningDays, 1, 30) &&
    isList(value.objectives, isString) && hasAlignedQuotes(value.objectiveSourceQuotes, value.objectives.length) &&
    isList(value.rules, isString) && hasAlignedQuotes(value.ruleSourceQuotes, value.rules.length) &&
    isUniqueRows(value.rubric, isRubric) && isUniqueRows(value.deliverables, isDeliverable) &&
    isUniqueRows(value.deadlines, isDeadline) && isUniqueRows(value.requiredSkills, isRequiredSkill) &&
    isUniqueRows(value.conflicts, isConflictDraft))) return false;

  // Discard bad page metadata without losing the draft or shifting citations.
  for (const item of [...value.rubric, ...value.deliverables, ...value.deadlines, ...value.requiredSkills]) {
    if (item.sourcePage !== undefined && !isSourcePage(item.sourcePage)) delete item.sourcePage;
  }
  sanitizeSourcePages(value, 'objectiveSourcePages', value.objectives.length);
  sanitizeSourcePages(value, 'ruleSourcePages', value.rules.length);
  return true;
}

export function isCompetitionAnalysis(value: unknown): value is CompetitionAnalysis {
  return isRecord(value) && (value.dataSourceLabel === 'ai' || value.dataSourceLabel === 'demo' || value.dataSourceLabel === 'manual') &&
    (value.analyzedAt === undefined || typeof value.analyzedAt === 'string') &&
    isBriefDraft(value) && isList(value.conflicts, isConflict);
}

function isMemberSkill(value: unknown): value is MemberSkill {
  return isRecord(value) && typeof value.skillName === 'string' && isSkillLevel(value.level);
}

export function isTeamMember(value: unknown): value is TeamMember {
  return isRecord(value) && isText(value.id) && typeof value.name === 'string' &&
    typeof value.preferredRole === 'string' && isNumberInRange(value.availableHoursPerDay, 0, 24) &&
    (value.goal === undefined || (typeof value.goal === 'string' && value.goal.length <= 300)) &&
    isList(value.skills, isMemberSkill) && (value.isSynthetic === undefined || typeof value.isSynthetic === 'boolean');
}

export const MAX_CV_TEXT_CHARS = 12_000;
export const MAX_EXTRACTED_SKILLS = 12;
export const MAX_SKILL_EVIDENCE_CHARS = 240;

export function isExtractedSkill(value: unknown): value is ExtractedSkill {
  return isRecord(value) && isText(value.skillName) && isSkillLevel(value.level) &&
    isText(value.evidence) && value.evidence.trim().length <= MAX_SKILL_EVIDENCE_CHARS;
}

export function isExtractedSkillProfile(value: unknown): value is ExtractedSkillProfile {
  return isRecord(value) && (value.name === undefined || isText(value.name)) &&
    (value.preferredRole === undefined || isText(value.preferredRole)) &&
    (value.availableHoursPerDay === undefined || isNumberInRange(value.availableHoursPerDay, 0, 24)) &&
    isList(value.skills, isExtractedSkill) && value.skills.length > 0 && value.skills.length <= MAX_EXTRACTED_SKILLS;
}

function isHolder(value: unknown): value is SkillGapEntry['holders'][number] {
  return isRecord(value) && isText(value.memberId) && typeof value.memberName === 'string' &&
    isNumberInRange(value.level, 0, 5) && Number.isInteger(value.level);
}

function isCoverSuggestion(value: unknown): value is SkillGapEntry['coverSuggestion'] {
  return isRecord(value) && (value.memberId === null || typeof value.memberId === 'string') &&
    (value.memberName === null || typeof value.memberName === 'string') &&
    isNumberInRange(value.extraHoursNeeded, 0, Infinity) && typeof value.note === 'string';
}

export function isSkillGapEntry(value: unknown): value is SkillGapEntry {
  return isRecord(value) && isText(value.skillId) && typeof value.skillName === 'string' &&
    isSkillLevel(value.requiredLevel) && isNumberInRange(value.bestTeamLevel, 0, 5) &&
    (value.bestMemberId === null || typeof value.bestMemberId === 'string') &&
    (value.bestMemberName === null || typeof value.bestMemberName === 'string') && isList(value.holders, isHolder) &&
    (value.status === 'Đủ' || value.status === 'Mỏng' || value.status === 'Thiếu') &&
    isList(value.linkedRubricNames, isString) && isNumberInRange(value.rubricPointsAtRisk, 0, Infinity) &&
    typeof value.explanation === 'string' && typeof value.suggestedAction === 'string' &&
    isCoverSuggestion(value.coverSuggestion) && typeof value.recommendTeamMatching === 'boolean';
}

function isAssignmentReason(value: unknown): value is AssignmentReason {
  return isRecord(value) && isText(value.skillMatch) && isText(value.availableHoursNote) &&
    isText(value.workloadNote) && isText(value.summary);
}

type TaskDraft = Omit<ExecutionTask, 'status' | 'assignmentChangedManually' | 'dependencies' | 'linkedRubricId' | 'linkedRubricWeight'> &
  Partial<Pick<ExecutionTask, 'dependencies' | 'linkedRubricId' | 'linkedRubricWeight'>>;

export function isTaskDraft(value: unknown): value is TaskDraft {
  return isRecord(value) && isText(value.id) && isText(value.title) &&
    typeof value.description === 'string' && isText(value.milestone) &&
    typeof value.assigneeId === 'string' && typeof value.backupAssigneeId === 'string' &&
    isNumberInRange(value.effortHours, Number.MIN_VALUE, Infinity) &&
    (value.dependencies === undefined || isList(value.dependencies, isText)) &&
    isList(value.acceptanceCriteria, isText) && value.acceptanceCriteria.length > 0 &&
    typeof value.linkedRubricName === 'string' && (value.linkedRubricId === undefined || typeof value.linkedRubricId === 'string') &&
    (value.linkedRubricWeight === undefined || isNumberInRange(value.linkedRubricWeight, 0, 100)) &&
    isText(value.requiredSkillName) && isSkillLevel(value.requiredSkillLevel) && isAssignmentReason(value.assignmentReason);
}

export function isExecutionTask(value: unknown): value is ExecutionTask {
  return isRecord(value) && (value.status === 'todo' || value.status === 'doing' || value.status === 'done') &&
    (value.assignmentChangedManually === undefined || typeof value.assignmentChangedManually === 'boolean') &&
    typeof value.linkedRubricId === 'string' && typeof value.linkedRubricWeight === 'number' &&
    Array.isArray(value.dependencies) && isTaskDraft(value);
}

export function isSubmissionItem(value: unknown): value is SubmissionItem {
  return isRecord(value) && isText(value.id) && typeof value.deliverableTitle === 'string' &&
    typeof value.requirement === 'string' && (value.optional === undefined || typeof value.optional === 'boolean') &&
    (value.status === 'Missing' || value.status === 'Not verified' || value.status === 'User-confirmed') &&
    typeof value.evidenceUrlOrNote === 'string' && typeof value.ownerMemberId === 'string' &&
    (value.warningNote === undefined || typeof value.warningNote === 'string');
}
