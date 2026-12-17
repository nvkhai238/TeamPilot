import type {
  BriefConflict,
  ChecklistStatus,
  CompetitionAnalysis,
  ExecutionTask,
  MemberWorkloadSummary,
  RequiredSkill,
  RubricCriterion,
  SkillGapEntry,
  SkillGapStatus,
  SubmissionItem,
  TaskReassignmentWarning,
  TeamMember,
} from '../types/teampilot.ts';

/**
 * Normalizes skill labels for resilient matching between brief requirements and member profiles.
 */
export function normalizeSkillName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim();
}

export function getMemberSkillLevel(member: TeamMember, skillName: string): number {
  const target = normalizeSkillName(skillName);
  if (!target) return 0;

  let exact = 0;
  let related = 0;
  for (const s of member.skills) {
    const candidate = normalizeSkillName(s.skillName);
    if (!candidate) continue;
    if (candidate === target) {
      exact = Math.max(exact, s.level);
    } else if (` ${candidate} `.includes(` ${target} `) || ` ${target} `.includes(` ${candidate} `)) {
      related = Math.max(related, s.level);
    }
  }
  return exact || related;
}

export function getLinkedRubric(ids: string[], names: string[], rubric: RubricCriterion[]) {
  if (ids.length) return rubric.filter((criterion) => ids.includes(criterion.id));
  const normalizedNames = names.map(normalizeSkillName).filter(Boolean);
  return rubric.filter((criterion) => normalizedNames.includes(normalizeSkillName(criterion.name)));
}

export function summarizeSkillGapRisk(gaps: SkillGapEntry[], requiredSkills: RequiredSkill[], rubric: RubricCriterion[]) {
  const atRisk = gaps.filter(({ status }) => status !== 'Đủ');
  const rank = { Thiếu: 0, Mỏng: 1, Đủ: 2 };
  const topGaps = atRisk
    .sort((a, b) => rank[a.status] - rank[b.status] || b.rubricPointsAtRisk - a.rubricPointsAtRisk)
    .slice(0, 3);
  const atRiskIds = new Set(atRisk.map(({ skillId }) => skillId));
  const criteriaIds = new Set(requiredSkills
    .filter(({ id }) => atRiskIds.has(id))
    .flatMap((skill) => getLinkedRubric(skill.linkedRubricIds, skill.linkedRubricNames, rubric).map(({ id }) => id)));
  const criteria = rubric.filter(({ id }) => criteriaIds.has(id));
  return { topGaps, criteria, totalPoints: criteria.reduce((sum, { weight }) => sum + weight, 0) };
}

/**
 * Deterministic Skill Gap evaluator used both for live recalculation when team members change
 * and as a structured baseline/fallback when comparing required skills vs team profiles.
 */
export function computeSkillGapMatrix(
  requiredSkills: RequiredSkill[],
  members: TeamMember[],
  rubric: RubricCriterion[]
): SkillGapEntry[] {
  return requiredSkills.map((req) => {
    const holders = members.map((m) => ({
      memberId: m.id,
      memberName: m.name,
      level: getMemberSkillLevel(m, req.name),
    }));

    const sorted = [...holders].sort((a, b) => b.level - a.level);
    const best = sorted.find((holder) => holder.level > 0) ?? { memberId: null, memberName: null, level: 0 };
    const strongCount = holders.filter((h) => h.level >= req.requiredLevel).length;

    let status: SkillGapStatus = 'Đủ';
    if (best.level === 0 || (best.level < req.requiredLevel && (best.level <= 1 || best.level < req.requiredLevel - 1))) {
      status = 'Thiếu';
    } else if (best.level < req.requiredLevel || (req.requiredLevel >= 4 && strongCount === 1 && holders.filter((h) => h.level >= req.requiredLevel - 1).length <= 1)) {
      status = 'Mỏng';
    }

    const linkedCriteria = getLinkedRubric(req.linkedRubricIds, req.linkedRubricNames, rubric);
    const linkedRubricNames = linkedCriteria.map((criterion) => criterion.name);
    const rubricPointsAtRisk = status === 'Đủ'
      ? 0
      : linkedCriteria.reduce((points, criterion) => points + criterion.weight, 0);

    let explanation = '';
    let suggestedAction = '';
    let coverNote = '';
    let extraHoursNeeded = 0;

    if (status === 'Đủ') {
      explanation = `${best.memberName ?? 'Thành viên'} đạt mức ${best.level}/5, đáp ứng yêu cầu ${req.requiredLevel}/5 cho nhóm tiêu chí ${linkedRubricNames.join(', ') || 'chính'}.`;
      suggestedAction = 'Giữ phân công chính và sắp xếp 1 thành viên dự phòng để rà soát chéo.';
      coverNote = 'Đội đã đủ năng lực nội bộ.';
    } else if (status === 'Mỏng') {
      const runnerUp = sorted[1];
      extraHoursNeeded = Math.max(2, (req.requiredLevel - best.level) * 3);
      explanation = `Mức cao nhất của đội là ${best.level}/5 (${best.memberName ?? 'chưa rõ'}), thấp hơn hoặc sát ngưỡng yêu cầu ${req.requiredLevel}/5 và thiếu người dự phòng.`;
      suggestedAction = runnerUp && runnerUp.level > 0
        ? `Giao ${best.memberName} làm chính, ${runnerUp.memberName} hỗ trợ kiểm tra chéo (dự trù thêm ${extraHoursNeeded} giờ).`
        : `Dành thêm ${extraHoursNeeded} giờ chuẩn bị mẫu khung và kiểm thử kỹ trước hạn nộp.`;
      coverNote = `${best.memberName ?? 'Thành viên chính'} có thể gánh thêm nhưng cần +${extraHoursNeeded} giờ dự phòng.`;
    } else {
      extraHoursNeeded = Math.max(4, (req.requiredLevel - best.level) * 3);
      explanation = `Không có thành viên nào đạt gần mức ${req.requiredLevel}/5 (cao nhất hiện tại chỉ ${best.level}/5). Nguy cơ ảnh hưởng trực tiếp ${rubricPointsAtRisk} điểm rubric (${linkedRubricNames.join(', ') || 'quan trọng'}).`;
      suggestedAction = `Tìm thêm thành viên qua Hustly Team Matching hoặc phân công ${best.memberName ?? 'người có nền tảng gần nhất'} học nhanh và dùng quy trình tối giản (tốn thêm ~${extraHoursNeeded} giờ).`;
      coverNote = best.memberName
        ? `${best.memberName} (mức ${best.level}/5) có thể tạm đỡ nếu được giảm tải task khác và bổ sung ${extraHoursNeeded} giờ.`
        : `Chưa có ai có kỹ năng này; nên tìm thêm qua Team Matching.`;
    }

    return {
      skillId: req.id,
      skillName: req.name,
      requiredLevel: req.requiredLevel,
      bestTeamLevel: best.level,
      bestMemberId: best.memberId,
      bestMemberName: best.memberName,
      holders,
      status,
      linkedRubricNames,
      rubricPointsAtRisk,
      explanation,
      suggestedAction,
      coverSuggestion: {
        memberId: best.memberId,
        memberName: best.memberName,
        extraHoursNeeded,
        note: coverNote,
      },
      recommendTeamMatching: status === 'Thiếu',
    };
  });
}

export function reconcileTaskAssignments(tasks: ExecutionTask[], members: TeamMember[]): ExecutionTask[] {
  const memberIds = new Set(members.map((member) => member.id));
  return tasks.map((task) => {
    const assigneeId = memberIds.has(task.assigneeId) ? task.assigneeId : '';
    const backupAssigneeId = memberIds.has(task.backupAssigneeId) && task.backupAssigneeId !== assigneeId
      ? task.backupAssigneeId : '';
    return {
      ...task,
      assigneeId,
      backupAssigneeId,
      assignmentChangedManually: task.assignmentChangedManually || assigneeId !== task.assigneeId,
    };
  });
}

export function computeMemberWorkloads(
  tasks: ExecutionTask[],
  members: TeamMember[],
  planningDays = 2
): MemberWorkloadSummary[] {
  const safeDays = Math.max(1, planningDays);
  return members.map((member) => {
    const memberTasks = tasks.filter((t) => t.assigneeId === member.id);
    const assignedHours = memberTasks.reduce((sum, t) => sum + (Number(t.effortHours) || 0), 0);
    const capacityHours = Math.max(0, member.availableHoursPerDay * safeDays);
    const utilizationPercent = capacityHours > 0
      ? Math.round((assignedHours / capacityHours) * 100)
      : assignedHours > 0 ? 100 : 0;
    return {
      memberId: member.id,
      memberName: member.name,
      assignedHours: Number(assignedHours.toFixed(1)),
      capacityHours: Number(capacityHours.toFixed(1)),
      utilizationPercent,
      isOverloaded: assignedHours > capacityHours,
      taskCount: memberTasks.length,
    };
  });
}

export function evaluateTaskReassignmentWarning(
  task: ExecutionTask,
  allTasks: ExecutionTask[],
  members: TeamMember[],
  planningDays = 2
): TaskReassignmentWarning {
  const assignee = members.find((m) => m.id === task.assigneeId);
  const workloads = computeMemberWorkloads(allTasks, members, planningDays);
  const workload = workloads.find((w) => w.memberId === task.assigneeId);

  const memberSkillLevel = assignee
    ? getMemberSkillLevel(assignee, task.requiredSkillName)
    : 0;
  const requiredLevel = Math.max(1, task.requiredSkillLevel || 1);
  const isOverloaded = workload ? workload.isOverloaded : false;
  const isSkillMismatch = memberSkillLevel < requiredLevel;

  const messages: string[] = [];
  if (isOverloaded && workload) {
    messages.push(
      `Quá tải giờ làm: ${assignee?.name ?? 'Thành viên'} đang gánh ${workload.assignedHours}h / ${workload.capacityHours}h khả dụng (${workload.utilizationPercent}%).`
    );
  }
  if (!assignee) {
    messages.push('Cần chọn người phụ trách công việc này.');
  } else if (isSkillMismatch) {
    messages.push(
      `Chưa đủ kỹ năng "${task.requiredSkillName}": ${assignee?.name ?? 'Thành viên'} ở mức ${memberSkillLevel}/5 (task yêu cầu ${requiredLevel}/5).`
    );
  }

  return {
    taskId: task.id,
    isOverloaded,
    isSkillMismatch,
    assigneeAssignedHours: workload?.assignedHours ?? 0,
    assigneeCapacityHours: workload?.capacityHours ?? 0,
    memberSkillLevel,
    requiredSkillLevel: requiredLevel,
    messages,
  };
}

export function computeKanbanProgress(tasks: ExecutionTask[]): {
  totalTasks: number;
  todoCount: number;
  doingCount: number;
  doneCount: number;
  totalEffort: number;
  doneEffort: number;
  progressPercent: number;
} {
  const totalTasks = tasks.length;
  if (totalTasks === 0) {
    return {
      totalTasks: 0,
      todoCount: 0,
      doingCount: 0,
      doneCount: 0,
      totalEffort: 0,
      doneEffort: 0,
      progressPercent: 0,
    };
  }

  let todoCount = 0;
  let doingCount = 0;
  let doneCount = 0;
  let totalEffort = 0;
  let doneEffort = 0;

  for (const t of tasks) {
    const effort = Number.isFinite(t.effortHours) && t.effortHours > 0 ? t.effortHours : 1;
    totalEffort += effort;
    if (t.status === 'todo') todoCount += 1;
    else if (t.status === 'doing') doingCount += 1;
    else if (t.status === 'done') {
      doneCount += 1;
      doneEffort += effort;
    }
  }

  const progressPercent = totalEffort > 0 ? Math.round((doneEffort / totalEffort) * 100) : 0;

  return {
    totalTasks,
    todoCount,
    doingCount,
    doneCount,
    totalEffort: Number(totalEffort.toFixed(1)),
    doneEffort: Number(doneEffort.toFixed(1)),
    progressPercent,
  };
}

export function evaluateBackupAssignmentWarning(
  task: ExecutionTask,
  tasks: ExecutionTask[],
  members: TeamMember[],
  planningDays: number,
): string[] {
  if (!task.backupAssigneeId) return [];
  const projected = { ...task, assigneeId: task.backupAssigneeId };
  const projectedTasks = tasks.map((item) => item.id === task.id ? projected : item);
  const { messages } = evaluateTaskReassignmentWarning(projected, projectedTasks, members, planningDays);
  return messages.map((message) => `Nếu người dự phòng tiếp nhận: ${message}`);
}

export const CHECKLIST_STATUS_LABELS: Record<ChecklistStatus, string> = {
  Missing: 'Thiếu',
  'Not verified': 'Chưa xác minh',
  'User-confirmed': 'Đã xác nhận',
};

export function evaluateSubmissionReadiness(
  checklist: SubmissionItem[],
  conflicts: BriefConflict[]
): {
  total: number;
  confirmedCount: number;
  missingCount: number;
  notVerifiedCount: number;
  unconfirmedConflicts: number;
  requiredIncomplete: number;
  isReadyToSubmit: boolean;
} {
  let confirmedCount = 0;
  let missingCount = 0;
  let notVerifiedCount = 0;
  let requiredIncomplete = 0;

  for (const item of checklist) {
    if (item.status === 'User-confirmed') confirmedCount += 1;
    else if (item.status === 'Missing') {
      missingCount += 1;
      if (!item.optional) requiredIncomplete += 1;
    } else {
      notVerifiedCount += 1;
      if (!item.optional) requiredIncomplete += 1;
    }
  }

  const unconfirmedConflicts = conflicts.filter((c) => !c.confirmed).length;

  return {
    total: checklist.length,
    confirmedCount,
    missingCount,
    notVerifiedCount,
    unconfirmedConflicts,
    requiredIncomplete,
    isReadyToSubmit: checklist.length > 0 && requiredIncomplete === 0 && unconfirmedConflicts === 0,
  };
}

export function buildSubmissionChecklistFromAnalysis(
  analysis: CompetitionAnalysis,
  members: TeamMember[],
  existing: SubmissionItem[] = [],
  previousDeliverables: CompetitionAnalysis['deliverables'] = []
): SubmissionItem[] {
  return analysis.deliverables.map((deliverable, index) => {
    const id = `sub-${deliverable.id || index + 1}`;
    const prior = existing.find((item) => item.id === id);
    const previous = previousDeliverables.find((item) => item.id === deliverable.id);
    const sameRequirement = previous === deliverable ||
      (prior?.deliverableTitle === deliverable.title && prior.requirement === deliverable.requirement);
    const sameOptional = Boolean(prior?.optional) === Boolean(deliverable.optional);

    return {
      id,
      deliverableTitle: deliverable.title,
      requirement: deliverable.requirement,
      optional: Boolean(deliverable.optional),
      status: sameRequirement ? prior?.status ?? 'Not verified' : 'Not verified',
      evidenceUrlOrNote: prior?.evidenceUrlOrNote ?? '',
      ownerMemberId: prior
        ? members.find((member) => member.id === prior.ownerMemberId)?.id ?? ''
        : members[index % Math.max(1, members.length)]?.id ?? '',
      warningNote: sameRequirement && sameOptional && prior?.warningNote
        ? prior.warningNote
        : deliverable.optional
        ? 'Hạng mục tùy chọn.'
        : 'Cần thành viên tự kiểm tra và xác nhận trước khi nộp.',
    };
  });
}

export function suggestInternalDeadline(analysis: Pick<CompetitionAnalysis, 'deadlines' | 'suggestedInternalDeadline'>): string {
  const flagged = analysis.deadlines.filter((deadline) => deadline.isConflict);
  const relativeSuggestion = 'Trước mốc hạn nộp sớm nhất ít nhất 3 giờ';
  if (!flagged.length) return analysis.suggestedInternalDeadline.trim() || relativeSuggestion;

  const times = flagged.map(({ datetime }) => {
    const value = datetime.trim();
    const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) +(\d{2}):(\d{2})$/.exec(value);
    const iso = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/.exec(value);
    const parts = local ? [local[3], local[2], local[1], local[4], local[5]] : iso?.slice(1);
    if (!parts) return NaN;
    const [year, month, day, hour, minute] = parts.map(Number);
    // Treat the brief's local clock as a wall time, independent of the device timezone.
    const time = new Date(Date.UTC(year, month - 1, day, hour, minute));
    return time.getUTCFullYear() === year && time.getUTCMonth() === month - 1 && time.getUTCDate() === day &&
      time.getUTCHours() === hour && time.getUTCMinutes() === minute ? time.getTime() : NaN;
  });
  if (times.some(Number.isNaN)) return relativeSuggestion;
  const [date, time] = new Date(Math.min(...times) - 3 * 60 * 60 * 1000).toISOString().split('T');
  return `${date.split('-').reverse().join('/')} ${time.slice(0, 5)}`;
}

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && Boolean(value.trim());
}

function hasStrings(row: JsonRecord, keys: string[]): boolean {
  return keys.every((key) => typeof row[key] === 'string');
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isText);
}

function hasAlignedSourceQuotes(findings: string[], quotes: unknown): boolean {
  return quotes === undefined || (Array.isArray(quotes) && quotes.length === findings.length &&
    quotes.every((quote) => typeof quote === 'string'));
}

function isNumberInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isSkillLevel(value: unknown): boolean {
  return isNumberInRange(value, 1, 5) && Number.isInteger(value);
}

function checkRows(value: unknown, check: (row: JsonRecord) => boolean): boolean {
  const ids = new Set<string>();
  return Array.isArray(value) && value.every((row) => {
    if (!isRecord(row) || !isText(row.id) || ids.has(row.id) || !check(row)) return false;
    ids.add(row.id);
    return true;
  });
}

function hasOptionalType(row: JsonRecord, key: string, type: 'string' | 'boolean') {
  return row[key] === undefined || typeof row[key] === type;
}

export function validateBriefAnalysisPayload(raw: unknown): CompetitionAnalysis | null {
  if (!isRecord(raw) || !isText(raw.competitionName) || !hasStrings(raw, ['track', 'suggestedInternalDeadline']) ||
    !isStringList(raw.objectives) || !isStringList(raw.rules) ||
    !hasAlignedSourceQuotes(raw.objectives, raw.objectiveSourceQuotes) ||
    !hasAlignedSourceQuotes(raw.rules, raw.ruleSourceQuotes) ||
    !isNumberInRange(raw.planningDays, 1, 30) || !Number.isInteger(raw.planningDays)) return null;

  if (!checkRows(raw.rubric, (row) =>
    isText(row.name) && hasStrings(row, ['description']) && isNumberInRange(row.weight, 0, 100) &&
    hasOptionalType(row, 'sourceQuote', 'string')
  ) || !checkRows(raw.deliverables, (row) =>
    isText(row.title) && hasStrings(row, ['requirement']) &&
    hasOptionalType(row, 'optional', 'boolean') && hasOptionalType(row, 'sourceQuote', 'string')
  ) || !checkRows(raw.deadlines, (row) =>
    isText(row.label) && isText(row.datetime) && hasStrings(row, ['source']) &&
    hasOptionalType(row, 'isConflict', 'boolean') && hasOptionalType(row, 'sourceQuote', 'string')
  ) || !checkRows(raw.requiredSkills, (row) =>
    isText(row.name) && isSkillLevel(row.requiredLevel) && hasStrings(row, ['importance']) &&
    isStringList(row.linkedRubricIds) && isStringList(row.linkedRubricNames) &&
    hasOptionalType(row, 'sourceQuote', 'string')
  ) || !checkRows(raw.conflicts, (row) =>
    isText(row.field) && hasStrings(row, ['description', 'sourceA', 'sourceB', 'suggestedResolution'])
  )) return null;

  const brief = raw as unknown as CompetitionAnalysis;
  const conflicts = brief.conflicts.map(({ chosenResolution: _chosenResolution, ...conflict }) => ({
    ...conflict,
    confirmed: false,
  }));
  const flagged = brief.deadlines.filter((deadline) => deadline.isConflict);
  const first = flagged[0];
  const second = flagged.find((deadline) => deadline.datetime !== first?.datetime);
  if (!conflicts.length && first && second) {
    conflicts.push({
      id: 'conflict-deadline',
      field: 'Hạn chót nộp bài',
      description: 'Tài liệu có các mốc hạn nộp khác nhau. Đội cần xác nhận mốc áp dụng.',
      sourceA: `${first.source}: ${first.datetime}`,
      sourceB: `${second.source}: ${second.datetime}`,
      suggestedResolution: 'Đối chiếu nguồn chính thức và tạm lên kế hoạch theo mốc sớm hơn.',
      confirmed: false,
    });
  }

  return {
    ...brief,
    competitionName: brief.competitionName.trim(),
    conflicts,
    suggestedInternalDeadline: suggestInternalDeadline(brief),
    dataSourceLabel: 'ai',
    analyzedAt: new Date().toISOString(),
  };
}

export function validateExecutionPlanPayload(
  raw: unknown,
  members: TeamMember[],
  rubric: RubricCriterion[]
): ExecutionTask[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.tasks) || !raw.tasks.length) return null;

  const memberIds = new Set(members.map((member) => member.id));
  if (!checkRows(raw.tasks, (task) =>
    isText(task.title) && hasStrings(task, ['description']) && isText(task.milestone) &&
    typeof task.assigneeId === 'string' && memberIds.has(task.assigneeId) &&
    typeof task.backupAssigneeId === 'string' &&
    (members.length === 1
      ? task.backupAssigneeId === '' || task.backupAssigneeId === task.assigneeId
      : memberIds.has(task.backupAssigneeId) && task.backupAssigneeId !== task.assigneeId) &&
    typeof task.effortHours === 'number' && Number.isFinite(task.effortHours) && task.effortHours > 0 &&
    (task.dependencies === undefined || isStringList(task.dependencies)) &&
    isStringList(task.acceptanceCriteria) && task.acceptanceCriteria.length > 0 &&
    typeof task.linkedRubricName === 'string' && hasOptionalType(task, 'linkedRubricId', 'string') &&
    (task.linkedRubricWeight === undefined || isNumberInRange(task.linkedRubricWeight, 0, 100)) &&
    isText(task.requiredSkillName) && isSkillLevel(task.requiredSkillLevel) &&
    isRecord(task.assignmentReason) &&
    ['skillMatch', 'availableHoursNote', 'workloadNote', 'summary'].every(
      (key) => isText((task.assignmentReason as JsonRecord)[key])
    )
  )) return null;

  return (raw.tasks as ExecutionTask[]).map((task) => {
    const criterion = rubric.find((item) => item.id === task.linkedRubricId) ??
      rubric.find((item) => normalizeSkillName(item.name) === normalizeSkillName(task.linkedRubricName));
    return {
      ...task,
      title: task.title.trim(),
      backupAssigneeId: members.length === 1 ? '' : task.backupAssigneeId,
      dependencies: task.dependencies ?? [],
      linkedRubricId: criterion?.id ?? '',
      linkedRubricName: criterion?.name ?? (task.linkedRubricName || 'Chung'),
      linkedRubricWeight: criterion?.weight ?? 0,
      assignmentChangedManually: false,
      status: 'todo',
    };
  });
}
