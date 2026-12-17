import type {
  BriefConflict,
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
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function getMemberSkillLevel(member: TeamMember, skillName: string): number {
  const target = normalizeSkillName(skillName);
  if (!target) return 0;

  let best = 0;
  for (const s of member.skills) {
    const candidate = normalizeSkillName(s.skillName);
    if (!candidate) continue;
    if (candidate === target || candidate.includes(target) || target.includes(candidate)) {
      if (s.level > best) best = s.level;
    }
  }
  return best;
}

export function calculateRubricPointsAtRisk(
  linkedRubricIds: string[],
  linkedRubricNames: string[],
  rubric: RubricCriterion[]
): number {
  const matched = new Set<string>();
  let points = 0;
  for (const c of rubric) {
    const idMatch = linkedRubricIds.includes(c.id);
    const nameMatch = linkedRubricNames.some(
      (n) => normalizeSkillName(n) === normalizeSkillName(c.name)
    );
    if ((idMatch || nameMatch) && !matched.has(c.id)) {
      matched.add(c.id);
      points += Number.isFinite(c.weight) ? c.weight : 0;
    }
  }
  return points;
}

/**
 * Deterministic Skill Gap evaluator used both for live recalculation when team members change
 * and as a structured baseline/fallback when comparing required skills vs team profiles.
 */
export function computeSkillGapMatrix(
  requiredSkills: RequiredSkill[],
  members: TeamMember[],
  rubric: RubricCriterion[],
  aiOverrides?: SkillGapEntry[]
): SkillGapEntry[] {
  const overrideMap = new Map<string, SkillGapEntry>();
  if (aiOverrides) {
    for (const item of aiOverrides) {
      overrideMap.set(normalizeSkillName(item.skillName), item);
    }
  }

  return requiredSkills.map((req) => {
    const holders = members.map((m) => ({
      memberId: m.id,
      memberName: m.name,
      level: getMemberSkillLevel(m, req.name),
    }));

    const sorted = [...holders].sort((a, b) => b.level - a.level);
    const best = sorted[0] ?? { memberId: null, memberName: null, level: 0 };
    const strongCount = holders.filter((h) => h.level >= req.requiredLevel).length;

    let status: SkillGapStatus = 'Đủ';
    if (best.level < req.requiredLevel - 1 || best.level <= 1) {
      status = 'Thiếu';
    } else if (best.level < req.requiredLevel || (req.requiredLevel >= 4 && strongCount === 1 && holders.filter((h) => h.level >= req.requiredLevel - 1).length <= 1)) {
      status = 'Mỏng';
    }

    const rubricPointsAtRisk = calculateRubricPointsAtRisk(
      req.linkedRubricIds,
      req.linkedRubricNames,
      rubric
    );

    const override = overrideMap.get(normalizeSkillName(req.name));

    let explanation = '';
    let suggestedAction = '';
    let coverNote = '';
    let extraHoursNeeded = 0;

    if (status === 'Đủ') {
      explanation = `${best.memberName ?? 'Thành viên'} đạt mức ${best.level}/5, đáp ứng yêu cầu ${req.requiredLevel}/5 cho nhóm tiêu chí ${req.linkedRubricNames.join(', ') || 'chính'}.`;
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
      explanation = `Không có thành viên nào đạt gần mức ${req.requiredLevel}/5 (cao nhất hiện tại chỉ ${best.level}/5). Nguy cơ ảnh hưởng trực tiếp ${rubricPointsAtRisk} điểm rubric (${req.linkedRubricNames.join(', ') || 'quan trọng'}).`;
      suggestedAction = `Tìm thêm thành viên qua Hustly Team Matching hoặc phân công ${best.memberName ?? 'người có nền tảng gần nhất'} học nhanh và dùng quy trình tối giản (tốn thêm ~${extraHoursNeeded} giờ).`;
      coverNote = best.memberName
        ? `${best.memberName} (mức ${best.level}/5) có thể tạm đỡ nếu được giảm tải task khác và bổ sung ${extraHoursNeeded} giờ.`
        : `Chưa có ai có kỹ năng này; nên tìm thêm qua Team Matching.`;
    }

    // Preserve AI narrative insights when the computed status still aligns with the AI evaluation
    const keepAiText = override && override.status === status;

    return {
      skillId: req.id,
      skillName: req.name,
      requiredLevel: req.requiredLevel,
      bestTeamLevel: best.level,
      bestMemberId: best.memberId,
      bestMemberName: best.memberName,
      holders,
      status,
      linkedRubricNames: req.linkedRubricNames,
      rubricPointsAtRisk,
      explanation: keepAiText && override.explanation ? override.explanation : explanation,
      suggestedAction: keepAiText && override.suggestedAction ? override.suggestedAction : suggestedAction,
      coverSuggestion: {
        memberId: best.memberId,
        memberName: best.memberName,
        extraHoursNeeded,
        note: keepAiText && override.coverSuggestion?.note ? override.coverSuggestion.note : coverNote,
      },
      recommendTeamMatching: status === 'Thiếu',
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
    const capacityHours = Math.max(1, member.availableHoursPerDay * safeDays);
    const utilizationPercent = Math.round((assignedHours / capacityHours) * 100);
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
  const isSkillMismatch = memberSkillLevel < requiredLevel - 1 || memberSkillLevel === 0;

  const messages: string[] = [];
  if (isOverloaded && workload) {
    messages.push(
      `Quá tải giờ làm: ${assignee?.name ?? 'Thành viên'} đang gánh ${workload.assignedHours}h / ${workload.capacityHours}h khả dụng (${workload.utilizationPercent}%).`
    );
  }
  if (isSkillMismatch) {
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
    const effort = Math.max(0.5, Number(t.effortHours) || 1);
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
  members: TeamMember[]
): SubmissionItem[] {
  const defaultOwnerId = members[0]?.id ?? '';
  return analysis.deliverables.map((deliv, index) => ({
    id: `sub-${deliv.id || index + 1}`,
    deliverableTitle: deliv.title,
    requirement: deliv.requirement,
    optional: Boolean(deliv.optional),
    status: 'Not verified',
    evidenceUrlOrNote: '',
    ownerMemberId: members[index % Math.max(1, members.length)]?.id ?? defaultOwnerId,
    warningNote: deliv.optional
      ? 'Hạng mục tùy chọn — không bắt buộc nhưng tăng tính minh bạch.'
      : 'Cần thành viên tự kiểm tra và xác nhận trước khi nộp.',
  }));
}

/**
 * Runtime JSON validation helpers for server-side Gemini responses (and client safety).
 */
export function validateBriefAnalysisPayload(raw: unknown): CompetitionAnalysis | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.competitionName !== 'string' || !obj.competitionName.trim()) return null;
  if (!Array.isArray(obj.rubric) || obj.rubric.length === 0) return null;
  if (!Array.isArray(obj.requiredSkills) || obj.requiredSkills.length === 0) return null;
  if (!Array.isArray(obj.deliverables)) return null;

  const rubric: RubricCriterion[] = obj.rubric.map((r, i) => {
    const rec = (r ?? {}) as Record<string, unknown>;
    return {
      id: typeof rec.id === 'string' && rec.id ? rec.id : `rubric-${i + 1}`,
      name: typeof rec.name === 'string' ? rec.name : `Tiêu chí ${i + 1}`,
      weight: typeof rec.weight === 'number' && Number.isFinite(rec.weight) ? rec.weight : 10,
      description: typeof rec.description === 'string' ? rec.description : '',
      sourceQuote: typeof rec.sourceQuote === 'string' ? rec.sourceQuote : undefined,
    };
  });

  const deliverables = obj.deliverables.map((d, i) => {
    const rec = (d ?? {}) as Record<string, unknown>;
    return {
      id: typeof rec.id === 'string' && rec.id ? rec.id : `deliv-${i + 1}`,
      title: typeof rec.title === 'string' ? rec.title : `Sản phẩm ${i + 1}`,
      requirement: typeof rec.requirement === 'string' ? rec.requirement : '',
      optional: Boolean(rec.optional),
      sourceQuote: typeof rec.sourceQuote === 'string' ? rec.sourceQuote : undefined,
    };
  });

  const deadlines = Array.isArray(obj.deadlines)
    ? obj.deadlines.map((dl, i) => {
        const rec = (dl ?? {}) as Record<string, unknown>;
        return {
          id: typeof rec.id === 'string' && rec.id ? rec.id : `dl-${i + 1}`,
          label: typeof rec.label === 'string' ? rec.label : `Mốc ${i + 1}`,
          datetime: typeof rec.datetime === 'string' ? rec.datetime : 'Chưa rõ',
          source: typeof rec.source === 'string' ? rec.source : 'Đề bài',
          isConflict: Boolean(rec.isConflict),
        };
      })
    : [];

  const requiredSkills: RequiredSkill[] = obj.requiredSkills.map((sk, i) => {
    const rec = (sk ?? {}) as Record<string, unknown>;
    const linkedIds = Array.isArray(rec.linkedRubricIds)
      ? rec.linkedRubricIds.filter((x): x is string => typeof x === 'string')
      : [];
    const linkedNames = Array.isArray(rec.linkedRubricNames)
      ? rec.linkedRubricNames.filter((x): x is string => typeof x === 'string')
      : [];
    return {
      id: typeof rec.id === 'string' && rec.id ? rec.id : `skill-${i + 1}`,
      name: typeof rec.name === 'string' ? rec.name : `Kỹ năng ${i + 1}`,
      requiredLevel:
        typeof rec.requiredLevel === 'number'
          ? Math.min(5, Math.max(1, Math.round(rec.requiredLevel)))
          : 3,
      linkedRubricIds: linkedIds,
      linkedRubricNames: linkedNames,
      importance: typeof rec.importance === 'string' ? rec.importance : '',
      sourceQuote: typeof rec.sourceQuote === 'string' ? rec.sourceQuote : undefined,
    };
  });

  const conflicts: BriefConflict[] = Array.isArray(obj.conflicts)
    ? obj.conflicts.map((cf, i) => {
        const rec = (cf ?? {}) as Record<string, unknown>;
        return {
          id: typeof rec.id === 'string' && rec.id ? rec.id : `conflict-${i + 1}`,
          field: typeof rec.field === 'string' ? rec.field : 'Thông tin chưa thống nhất',
          description: typeof rec.description === 'string' ? rec.description : '',
          sourceA: typeof rec.sourceA === 'string' ? rec.sourceA : '',
          sourceB: typeof rec.sourceB === 'string' ? rec.sourceB : '',
          suggestedResolution:
            typeof rec.suggestedResolution === 'string' ? rec.suggestedResolution : '',
          confirmed: false,
        };
      })
    : [];

  return {
    competitionName: obj.competitionName.trim(),
    track: typeof obj.track === 'string' ? obj.track : 'Chưa phân loại',
    objectives: Array.isArray(obj.objectives)
      ? obj.objectives.filter((x): x is string => typeof x === 'string')
      : [],
    deliverables,
    rules: Array.isArray(obj.rules)
      ? obj.rules.filter((x): x is string => typeof x === 'string')
      : [],
    rubric,
    deadlines,
    requiredSkills,
    conflicts,
    planningDays:
      typeof obj.planningDays === 'number' && obj.planningDays >= 1
        ? Math.min(14, Math.round(obj.planningDays))
        : 2,
    suggestedInternalDeadline:
      typeof obj.suggestedInternalDeadline === 'string' && obj.suggestedInternalDeadline.trim()
        ? obj.suggestedInternalDeadline.trim()
        : 'Trước hạn nộp chính thức ít nhất 3 giờ',
    dataSourceLabel: 'ai',
    analyzedAt: new Date().toISOString(),
  };
}

export function validateExecutionPlanPayload(
  raw: unknown,
  members: TeamMember[],
  rubric: RubricCriterion[]
): ExecutionTask[] | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.tasks) || obj.tasks.length === 0) return null;

  const memberIds = new Set(members.map((m) => m.id));
  const fallbackAssignee = members[0]?.id ?? '';
  const fallbackBackup = members[1]?.id ?? fallbackAssignee;

  const tasks: ExecutionTask[] = [];
  for (let i = 0; i < obj.tasks.length; i++) {
    const t = obj.tasks[i] as Record<string, unknown> | undefined;
    if (!t || typeof t.title !== 'string' || !t.title.trim()) return null;

    const rawAssigneeId = typeof t.assigneeId === 'string' ? t.assigneeId : '';
    const assigneeId = memberIds.has(rawAssigneeId) ? rawAssigneeId : fallbackAssignee;

    const rawBackupId = typeof t.backupAssigneeId === 'string' ? t.backupAssigneeId : '';
    const backupAssigneeId =
      memberIds.has(rawBackupId) && rawBackupId !== assigneeId
        ? rawBackupId
        : members.find((m) => m.id !== assigneeId)?.id ?? fallbackBackup;

    const linkedRubricName =
      typeof t.linkedRubricName === 'string' ? t.linkedRubricName : rubric[0]?.name ?? 'Chung';
    const matchedRubric = rubric.find(
      (r) =>
        r.id === t.linkedRubricId ||
        normalizeSkillName(r.name) === normalizeSkillName(linkedRubricName)
    );

    const reasonRec = (t.assignmentReason ?? {}) as Record<string, unknown>;

    tasks.push({
      id: typeof t.id === 'string' && t.id ? t.id : `task-${i + 1}`,
      title: t.title.trim(),
      description: typeof t.description === 'string' ? t.description : '',
      assigneeId,
      backupAssigneeId,
      effortHours:
        typeof t.effortHours === 'number' && t.effortHours > 0
          ? Math.min(40, Math.round(t.effortHours * 2) / 2)
          : 3,
      milestone: typeof t.milestone === 'string' ? t.milestone : `Mốc ${i + 1}`,
      dependencies: Array.isArray(t.dependencies)
        ? t.dependencies.filter((d): d is string => typeof d === 'string')
        : [],
      acceptanceCriteria: Array.isArray(t.acceptanceCriteria)
        ? t.acceptanceCriteria.filter((a): a is string => typeof a === 'string')
        : [],
      linkedRubricId: matchedRubric?.id ?? (typeof t.linkedRubricId === 'string' ? t.linkedRubricId : 'general'),
      linkedRubricName: matchedRubric?.name ?? linkedRubricName,
      linkedRubricWeight:
        matchedRubric?.weight ??
        (typeof t.linkedRubricWeight === 'number' ? t.linkedRubricWeight : 10),
      requiredSkillName:
        typeof t.requiredSkillName === 'string' && t.requiredSkillName
          ? t.requiredSkillName
          : 'Product Strategy',
      requiredSkillLevel:
        typeof t.requiredSkillLevel === 'number'
          ? Math.min(5, Math.max(1, Math.round(t.requiredSkillLevel)))
          : 3,
      assignmentReason: {
        skillMatch:
          typeof reasonRec.skillMatch === 'string'
            ? reasonRec.skillMatch
            : 'Khớp kỹ năng trọng tâm của công việc',
        availableHoursNote:
          typeof reasonRec.availableHoursNote === 'string'
            ? reasonRec.availableHoursNote
            : 'Phù hợp quỹ giờ khả dụng theo ngày',
        workloadNote:
          typeof reasonRec.workloadNote === 'string'
            ? reasonRec.workloadNote
            : 'Cân bằng tải việc trong đội',
        summary:
          typeof reasonRec.summary === 'string'
            ? reasonRec.summary
            : 'Được chọn dựa trên mức độ thành thạo kỹ năng và quỹ giờ còn trống.',
      },
      status: 'todo',
    });
  }

  return tasks;
}
