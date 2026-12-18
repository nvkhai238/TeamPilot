import type {
  BriefConflict,
  ChecklistStatus,
  CompetitionAnalysis,
  ExecutionTask,
  MemberSkill,
  MemberWorkloadSummary,
  RequiredSkill,
  RubricCriterion,
  SkillGapEntry,
  SkillGapStatus,
  SubmissionItem,
  TaskReassignmentWarning,
  TeamMember,
} from '../types/teampilot.ts';
import { isBriefDraft, isRecord, isTaskDraft, isText, isUniqueRows } from './teampilotValidation.ts';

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

export function mergeMemberSkill(
  skills: MemberSkill[], skillName: string, level: number, keepHigherLevel = false,
): MemberSkill[] {
  const target = normalizeSkillName(skillName);
  const merged: MemberSkill[] = [];
  let match: MemberSkill | undefined;
  for (const skill of skills) {
    if (normalizeSkillName(skill.skillName) !== target) {
      merged.push(skill);
      continue;
    }
    if (!match) {
      match = { skillName: skill.skillName, level };
      merged.push(match);
    }
    if (keepHigherLevel) match.level = Math.max(match.level, skill.level);
  }
  if (!match) merged.push({ skillName, level });
  return merged;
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
  const linked = rubric.filter((criterion) => ids.includes(criterion.id));
  if (ids.length && ids.every((id) => linked.some((criterion) => criterion.id === id))) return linked;
  const normalizedNames = names.map(normalizeSkillName).filter(Boolean);
  return rubric.filter((criterion) => linked.includes(criterion) || normalizedNames.includes(normalizeSkillName(criterion.name)));
}

export function getSkillLevelStatus(level: number, requiredLevel: number): SkillGapStatus {
  if (level >= requiredLevel) return 'Đủ';
  if (level === requiredLevel - 1 && level > 1) return 'Mỏng';
  return 'Thiếu';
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
  return { topGaps, criteria, totalPoints: totalRubricWeight(criteria) };
}

/**
 * Deterministic Skill Gap evaluator used both for live recalculation when team members change
 * and as a structured baseline/fallback when comparing required skills vs team profiles.
 */
export function computeSkillGapMatrix(
  requiredSkills: RequiredSkill[],
  members: TeamMember[],
  rubric: RubricCriterion[],
  matchedSkillsById?: ReadonlyMap<string, readonly string[]>,
): SkillGapEntry[] {
  return requiredSkills.map((req) => {
    const matchedNames = matchedSkillsById?.get(req.id);
    const normalizedMatches = matchedNames && new Set(matchedNames.map(normalizeSkillName).filter(Boolean));
    const holders = members.map((m) => ({
      memberId: m.id,
      memberName: m.name,
      level: normalizedMatches
        ? m.skills.reduce((highest, skill) => {
          if (!normalizedMatches.has(normalizeSkillName(skill.skillName))) return highest;
          return Math.max(highest, skill.level);
        }, 0)
        : getMemberSkillLevel(m, req.name),
    }));

    const sorted = [...holders].sort((a, b) => b.level - a.level);
    const best = sorted.find((holder) => holder.level > 0) ?? { memberId: null, memberName: null, level: 0 };
    const runnerUp = sorted[1];
    let status = getSkillLevelStatus(best.level, req.requiredLevel);
    if (status === 'Đủ' && req.requiredLevel >= 4 && (runnerUp?.level ?? 0) < req.requiredLevel - 1) {
      status = 'Mỏng';
    }

    const linkedCriteria = getLinkedRubric(req.linkedRubricIds, req.linkedRubricNames, rubric);
    const linkedRubricNames = linkedCriteria.map((criterion) => criterion.name);
    const rubricPointsAtRisk = status === 'Đủ'
      ? 0
      : totalRubricWeight(linkedCriteria);

    let explanation = '';
    let suggestedAction = '';
    let coverNote = '';
    let extraHoursNeeded = 0;

    if (status === 'Đủ') {
      explanation = `${best.memberName ?? 'Thành viên'} đạt mức ${best.level}/5, đáp ứng yêu cầu ${req.requiredLevel}/5 cho nhóm tiêu chí ${linkedRubricNames.join(', ') || 'chính'}.`;
      suggestedAction = 'Giữ phân công chính và sắp xếp 1 thành viên dự phòng để rà soát chéo.';
      coverNote = 'Đội đã đủ năng lực nội bộ.';
    } else if (status === 'Mỏng') {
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
  tasks: Pick<ExecutionTask, 'assigneeId' | 'effortHours'>[],
  members: TeamMember[],
  planningDays = 2
): MemberWorkloadSummary[] {
  const safeDays = Number.isFinite(planningDays) ? Math.max(1, planningDays) : 1;
  const totals = new Map<string, { hours: number; count: number }>();
  for (const { assigneeId, effortHours } of tasks) {
    const total = totals.get(assigneeId) ?? { hours: 0, count: 0 };
    if (Number.isFinite(effortHours) && effortHours > 0) total.hours += effortHours;
    total.count += 1;
    totals.set(assigneeId, total);
  }

  return members.map((member) => {
    const { hours: assignedHours, count: taskCount } = totals.get(member.id) ?? { hours: 0, count: 0 };
    const dailyHours = Number.isFinite(member.availableHoursPerDay) ? Math.max(0, member.availableHoursPerDay) : 0;
    const capacityHours = dailyHours * safeDays;
    const utilizationPercent = capacityHours > 0
      ? Math.round((assignedHours / capacityHours) * 100)
      : assignedHours > 0 ? 100 : 0;
    return {
      memberId: member.id,
      memberName: member.name,
      assignedHours: Number(assignedHours.toFixed(1)),
      capacityHours: Number(capacityHours.toFixed(1)),
      utilizationPercent,
      isOverloaded: assignedHours - capacityHours > capacityHours * Number.EPSILON * Math.max(1, taskCount),
      taskCount,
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
  if (workload?.isOverloaded) {
    messages.push(
      `Quá tải giờ làm: ${assignee?.name ?? 'Thành viên'} đang gánh ${workload.assignedHours}h / ${workload.capacityHours}h khả dụng (${workload.utilizationPercent}%).`
    );
  }
  if (!assignee) {
    messages.push('Cần chọn người phụ trách công việc này.');
  } else if (isSkillMismatch) {
    messages.push(
      `Chưa đủ kỹ năng "${task.requiredSkillName}": ${assignee.name} ở mức ${memberSkillLevel}/5 (task yêu cầu ${requiredLevel}/5).`
    );
  }

  return {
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
  unconfirmedConflicts: number;
  requiredIncomplete: number;
  isReadyToSubmit: boolean;
} {
  let confirmedCount = 0;
  let requiredIncomplete = 0;

  for (const item of checklist) {
    if (item.status === 'User-confirmed') confirmedCount += 1;
    else if (!item.optional) requiredIncomplete += 1;
  }

  const unconfirmedConflicts = conflicts.filter((c) => !c.confirmed).length;

  return {
    total: checklist.length,
    confirmedCount,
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
  const items = analysis.deliverables.map<SubmissionItem>((deliverable, index) => {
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

  // Keep submission instructions separate from the files the team must produce.
  const seen = new Set(items.map((item) => normalizeSkillName(item.requirement)));
  const submissionRule = /\b(nop|gui bai|dat ten (tep|file)|dong goi|drive|thu muc|chia se (tep|file|link|lien ket)|quyen xem|quyen truy cap|an danh|bieu mau|form|submit|submission|upload|folder|sharing|viewer|anyone with the link)\b/;
  const optionalRule = /\b(khong bat buoc|tuy chon|optional|not required)\b/;
  for (const rule of analysis.rules) {
    const key = normalizeSkillName(rule);
    if (!submissionRule.test(key) || seen.has(key)) continue;
    seen.add(key);
    const prior = existing.find((item) => item.id.startsWith('rule-') && item.requirement === rule);
    const index = items.length;
    items.push({
      id: 'rule-' + index,
      deliverableTitle: 'Quy định nộp bài',
      requirement: rule,
      optional: optionalRule.test(key),
      status: prior?.status ?? 'Not verified',
      evidenceUrlOrNote: prior?.evidenceUrlOrNote ?? '',
      ownerMemberId: prior
        ? members.find((member) => member.id === prior.ownerMemberId)?.id ?? ''
        : members[index % Math.max(1, members.length)]?.id ?? '',
    });
  }
  return items;
}

const vietnamDeadlineFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function parseDeadline(value: string): number {
  const text = value.trim()
    .replace(/^(.*?)\s+ngày\s+(\d.*)$/i, '$2 lúc $1')
    .replace(/^ngày\s+/i, '')
    .replace(/\s+tháng\s+|\s+năm\s+/gi, '/')
    .replace(/(\d)\s*(?:h|giờ)$/i, '$1h00');
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(?:lúc\s+)?(\d{1,2})(?::|\s*h\s*|\s+giờ\s+)(\d{2})$/i.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(text);
  const parts = local ? [local[3], local[2], local[1], local[4], local[5]] : iso?.slice(1, 6);
  if (!parts) return NaN;

  const [year, month, day, hour, minute] = parts.map(Number);
  const second = Number(iso?.[6] ?? 0);
  const wallTime = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (wallTime.getUTCFullYear() !== year || wallTime.getUTCMonth() !== month - 1 ||
    wallTime.getUTCDate() !== day || wallTime.getUTCHours() !== hour ||
    wallTime.getUTCMinutes() !== minute || wallTime.getUTCSeconds() !== second) return NaN;

  // Contemporary Vietnamese competition times without a zone use UTC+07:00.
  const dateTime = wallTime.toISOString().slice(0, 19);
  return Date.parse(`${dateTime}${iso?.[7] ?? ''}${iso?.[8] ?? '+07:00'}`);
}

export function suggestInternalDeadline(analysis: Pick<CompetitionAnalysis, 'deadlines' | 'suggestedInternalDeadline'>): string {
  const flagged = analysis.deadlines.filter(({ isConflict }) => isConflict);
  const suggestion = analysis.suggestedInternalDeadline.trim();
  const relative = 'Trước mốc hạn nộp sớm nhất ít nhất 3 giờ';
  const candidates = flagged.length ? flagged : analysis.deadlines.length === 1 ? analysis.deadlines : [];
  if (!candidates.length) return suggestion || relative;

  const times = candidates.map(({ datetime }) => parseDeadline(datetime));
  if (times.some(Number.isNaN)) return relative;
  const safeTime = Math.min(...times) - 3 * 60 * 60 * 1000;
  if (!flagged.length && parseDeadline(suggestion) <= safeTime) return suggestion;
  return vietnamDeadlineFormat.format(safeTime).replace(', ', ' ');
}

export function isDeadlineConflict({ field }: BriefConflict): boolean {
  return /\b(?:deadline|han chot|han nop|thoi han|gio nop|moc nop|moc thoi gian)\b/.test(normalizeSkillName(field));
}

export function totalRubricWeight(rubric: RubricCriterion[]): number {
  const total = rubric.reduce((sum, item) => sum + item.weight, 0);
  return Number(total.toFixed(10));
}

// Only infer units at import time. Edits in the percentage field are already percentages.
export function normalizeRubricWeights(rubric: RubricCriterion[]): RubricCriterion[] {
  const quotedWeights = rubric.map(({ sourceQuote }) => {
    const matches = sourceQuote?.match(/\d+(?:[.,]\d+)?\s*%/g);
    return matches?.length === 1 ? Number.parseFloat(matches[0].replace(',', '.')) : undefined;
  });
  const fractionalScale = totalRubricWeight(rubric) === 1 &&
    rubric.filter(({ weight }) => weight > 0).length > 1 &&
    !rubric.some(({ weight }, index) => weight > 0 && quotedWeights[index] === weight);

  return rubric.map((item, index) => {
    if (item.weight <= 0 || item.weight > 1) return item;
    const percent = Number((item.weight * 100).toFixed(10));
    return fractionalScale || quotedWeights[index] === percent ? { ...item, weight: percent } : item;
  });
}

export function validateBriefAnalysisPayload(raw: unknown): CompetitionAnalysis | null {
  if (!isBriefDraft(raw) || !isText(raw.competitionName) || !Number.isInteger(raw.planningDays) ||
    !raw.objectives.every(isText) || !raw.rules.every(isText) ||
    !raw.rubric.every(({ name }) => isText(name)) ||
    !raw.deliverables.every(({ title }) => isText(title)) ||
    !raw.deadlines.every(({ label, datetime }) => isText(label) && isText(datetime)) ||
    !raw.requiredSkills.every(({ name, linkedRubricNames }) => isText(name) && linkedRubricNames.every(isText))) {
    return null;
  }

  const conflicts: BriefConflict[] = raw.conflicts.map(({ id, field, description, sourceA, sourceB, suggestedResolution }) => ({
    id, field, description, sourceA, sourceB, suggestedResolution, confirmed: false,
  }));
  const flagged = raw.deadlines.filter((deadline) => deadline.isConflict);
  const first = flagged[0];
  const firstTime = first ? parseDeadline(first.datetime) : NaN;
  const second = flagged.find((deadline) => deadline.datetime !== first?.datetime &&
    parseDeadline(deadline.datetime) !== firstTime);
  const hasDeadlineConflict = conflicts.some(isDeadlineConflict);
  if (!hasDeadlineConflict && first && second) {
    const ids = new Set(conflicts.map(({ id }) => id));
    let id = 'conflict-deadline';
    for (let suffix = 2; ids.has(id); suffix++) id = `conflict-deadline-${suffix}`;
    conflicts.push({
      id,
      field: 'Hạn chót nộp bài',
      description: 'Tài liệu có các mốc hạn nộp khác nhau. Đội cần xác nhận mốc áp dụng.',
      sourceA: `${first.source}: ${first.datetime}`,
      sourceB: `${second.source}: ${second.datetime}`,
      suggestedResolution: 'Đối chiếu nguồn chính thức và tạm lên kế hoạch theo mốc sớm hơn.',
      confirmed: false,
    });
  }

  const equivalentDeadlines = !hasDeadlineConflict && flagged.length > 1 && !second && Number.isFinite(firstTime);
  return {
    ...raw,
    competitionName: raw.competitionName.trim(),
    rubric: normalizeRubricWeights(raw.rubric),
    deadlines: equivalentDeadlines
      ? raw.deadlines.map((deadline) => deadline.isConflict ? { ...deadline, isConflict: false } : deadline)
      : raw.deadlines,
    conflicts,
    suggestedInternalDeadline: suggestInternalDeadline(raw),
    dataSourceLabel: 'ai',
    analyzedAt: new Date().toISOString(),
  };
}

export function hasValidDependencies(tasks: { id: string; dependencies?: string[] }[]): boolean {
  // Resolve prerequisites in any payload order. If no task can be resolved, a
  // prerequisite is missing or the remaining tasks depend on one another.
  const resolved = new Set<string>();
  while (resolved.size < tasks.length) {
    const previousSize = resolved.size;
    for (const { id, dependencies = [] } of tasks) {
      if (dependencies.every((dependency) => resolved.has(dependency))) resolved.add(id);
    }
    if (previousSize === resolved.size) return false;
  }
  return true;
}

export function validateExecutionPlanPayload(
  raw: unknown,
  members: TeamMember[],
  rubric: RubricCriterion[],
  planningDays = 2
): ExecutionTask[] | null {
  if (!isRecord(raw) || !isUniqueRows(raw.tasks, isTaskDraft) || !raw.tasks.length) return null;

  const memberIds = new Set(members.map(({ id }) => id));
  const tasks = raw.tasks;
  if (!tasks.every(({ assigneeId, backupAssigneeId }) => memberIds.has(assigneeId) &&
    (members.length === 1
      ? backupAssigneeId === '' || backupAssigneeId === assigneeId
      : memberIds.has(backupAssigneeId) && backupAssigneeId !== assigneeId))) return null;

  if (!hasValidDependencies(tasks)) return null;
  if (computeMemberWorkloads(tasks, members, planningDays).some((member) => member.isOverloaded)) return null;

  return tasks.map((task) => {
    const ids = task.linkedRubricId ? [task.linkedRubricId] : [];
    const [criterion] = getLinkedRubric(ids, [task.linkedRubricName], rubric);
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
