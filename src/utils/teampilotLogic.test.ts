import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSkillGapMatrix,
  computeMemberWorkloads,
  evaluateTaskReassignmentWarning,
  computeKanbanProgress,
  evaluateSubmissionReadiness,
  buildSubmissionChecklistFromAnalysis,
  getMemberSkillLevel,
  mergeMemberSkill,
  reconcileTaskAssignments,
  suggestInternalDeadline,
  summarizeSkillGapRisk,
  evaluateBackupAssignmentWarning,
  validateBriefAnalysisPayload,
  validateExecutionPlanPayload,
} from './teampilotLogic.ts';
import {
  DEMO_ANALYSIS,
  DEMO_TEAM_MEMBERS,
  DEMO_TASKS,
  DEMO_SUBMISSION_CHECKLIST,
} from '../data/demoHackHustly.ts';

test('mergeMemberSkill keeps the higher level unless the review explicitly changes it', () => {
  const skills = [{ skillName: 'Thiết kế', level: 4 }, { skillName: 'React', level: 2 }];
  assert.deepEqual(mergeMemberSkill(skills, 'thiet ke', 2, true), skills);
  assert.deepEqual(mergeMemberSkill(skills, 'thiet ke', 5, true), [
    { skillName: 'Thiết kế', level: 5 }, { skillName: 'React', level: 2 },
  ]);
  assert.deepEqual(mergeMemberSkill(skills, 'thiet ke', 1), [
    { skillName: 'Thiết kế', level: 1 }, { skillName: 'React', level: 2 },
  ]);
  assert.deepEqual(mergeMemberSkill(skills, 'SQL', 2, true), [...skills, { skillName: 'SQL', level: 2 }]);
  assert.equal(skills[0].level, 4);
});

test('computeSkillGapMatrix detects deliberate Video Editing gap in HACK@HUSTLY demo', () => {
  const matrix = computeSkillGapMatrix(
    DEMO_ANALYSIS.requiredSkills,
    DEMO_TEAM_MEMBERS,
    DEMO_ANALYSIS.rubric
  );

  const videoGap = matrix.find((g) => g.skillName === 'Video Editing & Pitching');
  assert.ok(videoGap, 'Expected Video Editing & Pitching in matrix');
  assert.equal(videoGap.status, 'Thiếu');
  assert.equal(videoGap.bestTeamLevel, 2);
  assert.equal(videoGap.recommendTeamMatching, true);
  assert.equal(videoGap.rubricPointsAtRisk, 35); // Product vision 20 + Creativity 15

  const fullstackGap = matrix.find((g) => g.skillName === 'Full-stack & Gemini AI');
  assert.ok(fullstackGap);
  assert.equal(fullstackGap.bestTeamLevel, 4);
});

test('skill gap mappings use the highest profile level among normalized matches for each member', () => {
  const requirement = { ...DEMO_ANALYSIS.requiredSkills[0], name: 'Phát triển Web & Tích hợp AI', requiredLevel: 4 };
  const members = [
    { ...DEMO_TEAM_MEMBERS[0], skills: [
      { skillName: 'Phát triển API', level: 2 },
      { skillName: 'Full-stack & Gemini AI', level: 4 },
      { skillName: 'Video Editing & Pitching', level: 5 },
    ] },
    { ...DEMO_TEAM_MEMBERS[1], skills: [{ skillName: 'Phát triển API', level: 3 }] },
  ];
  const matches = new Map([[requirement.id, ['phat trien api', 'Full-stack & Gemini AI']]]);
  const [gap] = computeSkillGapMatrix([requirement], members, DEMO_ANALYSIS.rubric, matches);

  assert.deepEqual(gap.holders.map(({ level }) => level), [4, 3]);
  assert.equal(gap.bestTeamLevel, 4);
  assert.equal(gap.bestMemberId, members[0].id);
  assert.equal(gap.status, 'Đủ');
  assert.equal(gap.rubricPointsAtRisk, 0);
});

test('skill gap mappings ignore unknown names without treating them as partial matches', () => {
  const requirement = { ...DEMO_ANALYSIS.requiredSkills[0], name: 'Thiết kế & Truyền đạt (Memo / Video)' };
  const member = { ...DEMO_TEAM_MEMBERS[0], skills: [{ skillName: 'Video Editing & Pitching', level: 5 }] };
  const matches = new Map([[requirement.id, ['Video Editing']]]);
  const [gap] = computeSkillGapMatrix([requirement], [member], DEMO_ANALYSIS.rubric, matches);

  assert.equal(gap.holders[0].level, 0);
  assert.equal(gap.bestTeamLevel, 0);
  assert.equal(gap.status, 'Thiếu');
});

test('skill gap summary counts each exposed rubric criterion once across all gaps', () => {
  const { requiredSkills, rubric } = DEMO_ANALYSIS;
  const skills = ['req-video', 'req-memo', 'req-product', 'req-fullstack'].map((id) =>
    requiredSkills.find((skill) => skill.id === id)!,
  );
  const gaps = computeSkillGapMatrix(skills, [], rubric);
  const result = summarizeSkillGapRisk(gaps, skills, rubric);
  assert.equal(result.topGaps.length, 3);
  assert.equal(result.totalPoints, 100);
  assert.equal(result.criteria.length, 6);
  assert.equal(summarizeSkillGapRisk(gaps.map((gap) => ({ ...gap, status: 'Đủ' })), skills, rubric).totalPoints, 0);
});

test('computeMemberWorkloads and evaluateTaskReassignmentWarning detect overload and skill mismatch', () => {
  // Reassign Minh Khoi's task-1 (6h, requires Full-stack & Gemini AI level 4) to Thanh Ha (4h/day * 2 = 8h cap, skill level 1)
  // Also assign task-2 (6h) and task-4 (4h) to Thanh Ha -> 6+6+4+4.5 = 20.5h > 8h cap -> overloaded AND skill mismatch
  const reassignedTasks = DEMO_TASKS.map((t) =>
    t.id === 'task-1' || t.id === 'task-2' || t.id === 'task-4'
      ? { ...t, assigneeId: 'mem-ha' }
      : t
  );

  const workloads = computeMemberWorkloads(reassignedTasks, DEMO_TEAM_MEMBERS, 2);
  const haLoad = workloads.find((w) => w.memberId === 'mem-ha');
  assert.ok(haLoad);
  assert.equal(haLoad.isOverloaded, true);
  assert.equal(haLoad.capacityHours, 8);
  assert.equal(haLoad.assignedHours, 20.5);

  const targetTask = reassignedTasks.find((t) => t.id === 'task-1')!;
  const warning = evaluateTaskReassignmentWarning(targetTask, reassignedTasks, DEMO_TEAM_MEMBERS, 2);
  assert.equal(warning.isOverloaded, true);
  assert.equal(warning.isSkillMismatch, true);
  assert.equal(warning.messages.length, 2);
});

test('computeKanbanProgress weights progress by effortHours', () => {
  const progress = computeKanbanProgress(DEMO_TASKS);
  assert.equal(progress.totalTasks, 6);
  assert.equal(progress.doneCount, 1);
  assert.equal(progress.doingCount, 2);
  assert.equal(progress.todoCount, 3);
  assert.equal(progress.doneEffort, 6);
  assert.equal(progress.totalEffort, 30);
  assert.equal(progress.progressPercent, 20);
});

test('evaluateSubmissionReadiness requires conflict confirmation and all mandatory deliverables confirmed', () => {
  const initialReadiness = evaluateSubmissionReadiness(
    DEMO_SUBMISSION_CHECKLIST,
    DEMO_ANALYSIS.conflicts
  );
  assert.equal(initialReadiness.isReadyToSubmit, false);
  assert.equal(initialReadiness.unconfirmedConflicts, 1);
  assert.equal(initialReadiness.requiredIncomplete, 6);

  const allConfirmedChecklist = DEMO_SUBMISSION_CHECKLIST.map((item) =>
    item.optional ? item : { ...item, status: 'User-confirmed' as const }
  );
  const confirmedConflicts = DEMO_ANALYSIS.conflicts.map((c) => ({ ...c, confirmed: true }));
  const ready = evaluateSubmissionReadiness(allConfirmedChecklist, confirmedConflicts);
  assert.equal(ready.isReadyToSubmit, true);
});

test('validateBriefAnalysisPayload and validateExecutionPlanPayload reject invalid shapes and accept valid JSON', () => {
  assert.equal(validateBriefAnalysisPayload(null), null);
  assert.equal(validateBriefAnalysisPayload({ competitionName: '' }), null);

  const validBrief = validateBriefAnalysisPayload({
    ...DEMO_ANALYSIS,
    competitionName: 'Test Hack',
    rubric: [{ id: 'r1', name: 'Feasibility', weight: 50, description: 'Tech' }],
    deliverables: [{ id: 'd1', title: 'App', requirement: 'Live URL' }],
    requiredSkills: [{ id: 's1', name: 'React', requiredLevel: 4, linkedRubricIds: ['r1'], linkedRubricNames: ['Feasibility'], importance: 'Prototype' }],
  });
  assert.ok(validBrief);
  assert.equal(validBrief.competitionName, 'Test Hack');

  assert.equal(validateExecutionPlanPayload({ tasks: [] }, DEMO_TEAM_MEMBERS, DEMO_ANALYSIS.rubric), null);
  const validPlan = validateExecutionPlanPayload(
    {
      tasks: [
        {
          ...DEMO_TASKS[0],
          id: 't1',
          title: 'Build API',
          assigneeId: 'mem-khoi',
          backupAssigneeId: 'mem-bao',
          effortHours: 5,
          linkedRubricName: 'Feasibility',
          requiredSkillName: 'Full-stack & Gemini AI',
          requiredSkillLevel: 4,
          assignmentReason: {
            skillMatch: '4/5',
            availableHoursNote: '7h/day',
            workloadNote: '5h/14h',
            summary: 'Best fit',
          },
        },
      ],
    },
    DEMO_TEAM_MEMBERS,
    DEMO_ANALYSIS.rubric
  );
  assert.ok(validPlan);
  assert.equal(validPlan.length, 1);
  assert.equal(validPlan[0].status, 'todo');
});

test('brief extraction rejects malformed nested fields and retains unresolved deadline conflicts', () => {
  for (const patch of [
    { rubric: [null] },
    { deliverables: [{ ...DEMO_ANALYSIS.deliverables[0], optional: 'false' }] },
    { requiredSkills: [{ ...DEMO_ANALYSIS.requiredSkills[0], requiredLevel: 6 }] },
    { deadlines: [DEMO_ANALYSIS.deadlines[0], DEMO_ANALYSIS.deadlines[0]] },
    { rules: [10] },
  ]) {
    assert.equal(validateBriefAnalysisPayload({ ...DEMO_ANALYSIS, ...patch }), null);
  }
  const analysis = validateBriefAnalysisPayload({ ...DEMO_ANALYSIS, conflicts: [] });
  assert.equal(analysis?.conflicts.length, 1);
  assert.equal(analysis?.conflicts[0].confirmed, false);
  assert.match(analysis?.conflicts[0].sourceA ?? '', /21:00/);
  assert.match(analysis?.conflicts[0].sourceB ?? '', /23:59/);
});

test('brief extraction keeps citations beside their original objectives and rules', () => {
  const input = { ...DEMO_ANALYSIS, objectives: ['Một mục tiêu'], objectiveSourceQuotes: ['Trang 2'],
    rules: ['Một quy định'], ruleSourceQuotes: ['Trang 4'] };
  const result = validateBriefAnalysisPayload(input);
  assert.deepEqual(result?.objectiveSourceQuotes, ['Trang 2']);
  assert.deepEqual(result?.ruleSourceQuotes, ['Trang 4']);
  assert.equal(validateBriefAnalysisPayload({ ...input, objectiveSourceQuotes: ['Trang 2', 'Trang 3'] }), null);
  assert.equal(validateBriefAnalysisPayload({ ...input, ruleSourceQuotes: [42] }), null);
});

test('brief validation keeps positive integer pages and drops invalid pages without losing findings', () => {
  for (const sourcePage of [1, 3, 0, -1, 1.5, '3']) {
    const result = validateBriefAnalysisPayload({
      ...DEMO_ANALYSIS,
      rubric: [{ ...DEMO_ANALYSIS.rubric[0], sourcePage }],
      deliverables: [{ ...DEMO_ANALYSIS.deliverables[0], sourcePage }],
      deadlines: [{ ...DEMO_ANALYSIS.deadlines[0], sourcePage }],
      requiredSkills: [{ ...DEMO_ANALYSIS.requiredSkills[0], sourcePage }],
    });
    assert.ok(result);
    for (const row of [result.rubric[0], result.deliverables[0], result.deadlines[0], result.requiredSkills[0]]) {
      assert.ok(row.sourceQuote);
      if (sourcePage === 1 || sourcePage === 3) assert.equal(row.sourcePage, sourcePage);
      else assert.ok(!('sourcePage' in row));
    }
  }
});

test('brief validation preserves page positions and discards misaligned page lists', () => {
  const result = validateBriefAnalysisPayload({
    ...DEMO_ANALYSIS,
    objectives: ['A', 'B', 'C'], objectiveSourceQuotes: ['a', 'b', 'c'], objectiveSourcePages: [null, -1, 4],
    rules: ['D'], ruleSourceQuotes: ['d'], ruleSourcePages: [3, 6],
  });
  assert.deepEqual(result?.objectiveSourcePages, [null, null, 4]);
  assert.equal(result?.ruleSourcePages, undefined);
});

test('internal deadline leaves three hours before the earliest flagged time, including across midnight', () => {
  const deadlines = DEMO_ANALYSIS.deadlines.map((deadline, index) => ({
    ...deadline,
    datetime: ['20/12/2026 01:30', '20/12/2026 03:00', '19/12/2026 18:00'][index],
  }));
  assert.equal(suggestInternalDeadline({ ...DEMO_ANALYSIS, deadlines }), '19/12/2026 22:30');
  assert.equal(suggestInternalDeadline({ ...DEMO_ANALYSIS, deadlines: [
    { ...deadlines[0], datetime: '31/11/2026 01:30' }, deadlines[1],
  ] }), 'Trước mốc hạn nộp sớm nhất ít nhất 3 giờ');
});

test('plan validation rejects fabricated assignments, duplicate IDs and missing explanations', () => {
  const task = DEMO_TASKS[0];
  for (const tasks of [
    [{ ...task, assigneeId: 'unknown' }],
    [{ ...task, backupAssigneeId: task.assigneeId }],
    [{ ...task, assignmentReason: {} }],
    [{ ...task, effortHours: 0 }],
    [task, task],
  ]) {
    assert.equal(validateExecutionPlanPayload({ tasks }, DEMO_TEAM_MEMBERS, DEMO_ANALYSIS.rubric), null);
  }
});

test('skill matching handles Vietnamese đ, prefers exact levels and avoids partial words', () => {
  const member = {
    ...DEMO_TEAM_MEMBERS[0],
    skills: [{ skillName: 'Đồ họa', level: 1 }, { skillName: 'Đồ họa 3D', level: 5 }, { skillName: 'JavaScript', level: 4 }],
  };
  assert.equal(getMemberSkillLevel(member, 'Do hoa'), 1);
  assert.equal(getMemberSkillLevel(member, 'Java'), 0);
  const requirement = { ...DEMO_ANALYSIS.requiredSkills[0], name: 'Đồ họa', requiredLevel: 1 };
  const matrix = computeSkillGapMatrix([requirement], [member], DEMO_ANALYSIS.rubric);
  assert.equal(matrix[0].status, 'Đủ');
  assert.equal(matrix[0].rubricPointsAtRisk, 0);
});

test('reassignment warns for a one-level shortfall and a zero-hour member', () => {
  const task = DEMO_TASKS[0];
  const member = {
    ...DEMO_TEAM_MEMBERS[0],
    availableHoursPerDay: 0,
    skills: [{ skillName: task.requiredSkillName, level: task.requiredSkillLevel - 1 }],
  };
  const warning = evaluateTaskReassignmentWarning(task, [task], [member]);
  assert.equal(warning.isSkillMismatch, true);
  assert.equal(warning.isOverloaded, true);
  assert.equal(warning.assigneeCapacityHours, 0);
});

test('backup warnings show projected overload and skill mismatch without counting standby effort as assigned', () => {
  const task = { ...DEMO_TASKS[0], backupAssigneeId: 'mem-ha' };
  const tasks = [task, DEMO_TASKS[5]];
  const workloads = computeMemberWorkloads(tasks, DEMO_TEAM_MEMBERS, 2);
  assert.equal(workloads.find(({ memberId }) => memberId === 'mem-ha')?.assignedHours, 4.5);
  const warnings = evaluateBackupAssignmentWarning(task, tasks, DEMO_TEAM_MEMBERS, 2);
  assert.match(warnings[0], /10\.5h \/ 8h/);
  assert.match(warnings[1], /1\/5.*4\/5/);
  assert.deepEqual(evaluateBackupAssignmentWarning({ ...task, backupAssigneeId: '' }, tasks, DEMO_TEAM_MEMBERS, 2), []);
});

test('checklist sync keeps unchanged confirmations and reopens an edited requirement', () => {
  const original = buildSubmissionChecklistFromAnalysis(DEMO_ANALYSIS, DEMO_TEAM_MEMBERS);
  const existing = original.map((item) => ({ ...item, status: 'User-confirmed' as const, evidenceUrlOrNote: 'Đã kiểm tra' }));
  const deliverables = DEMO_ANALYSIS.deliverables.slice(0, 2).map((item, index) =>
    index === 1 ? { ...item, requirement: 'Yêu cầu mới' } : item
  );
  const synced = buildSubmissionChecklistFromAnalysis(
    { ...DEMO_ANALYSIS, deliverables },
    DEMO_TEAM_MEMBERS.slice(1),
    existing
  );
  assert.equal(synced.length, 5);
  assert.equal(synced[0].status, 'User-confirmed');
  assert.equal(synced[0].evidenceUrlOrNote, 'Đã kiểm tra');
  assert.equal(synced[0].ownerMemberId, '');
  assert.equal(synced[1].status, 'Not verified');
  assert.equal(synced[1].requirement, 'Yêu cầu mới');
});

test('removing an assignee preserves progress and leaves the assignment open', () => {
  const members = DEMO_TEAM_MEMBERS.filter((member) => member.id !== DEMO_TASKS[0].assigneeId);
  const [task] = reconcileTaskAssignments([DEMO_TASKS[0]], members);
  assert.equal(task.assigneeId, '');
  assert.equal(task.backupAssigneeId, DEMO_TASKS[0].backupAssigneeId);
  assert.equal(task.status, 'done');
  assert.equal(task.assignmentChangedManually, true);
});

test('weighted progress uses the actual effort of short tasks', () => {
  const tasks = [
    { ...DEMO_TASKS[0], effortHours: 0.25, status: 'done' as const },
    { ...DEMO_TASKS[1], effortHours: 0.75, status: 'todo' as const },
  ];
  assert.equal(computeKanbanProgress(tasks).progressPercent, 25);
});

test('skill gaps recover rubric links by name when their IDs no longer resolve', () => {
  const { rubric, requiredSkills } = DEMO_ANALYSIS;
  for (const linkedRubricIds of [['stale-id'], ['rubric-feasibility', 'stale-id']]) {
    const skill = { ...requiredSkills[0], linkedRubricIds };
    const [gap] = computeSkillGapMatrix([skill], [], rubric);
    assert.equal(gap.status, 'Thiếu');
    assert.equal(gap.rubricPointsAtRisk, 35);
    assert.equal(summarizeSkillGapRisk([gap], [skill], rubric).totalPoints, 35);
  }
});

test('advanced skills are thin with a single expert and sufficient with a near-level backup', () => {
  const { rubric, requiredSkills } = DEMO_ANALYSIS;
  const skill = requiredSkills[0];
  const expert = { ...DEMO_TEAM_MEMBERS[0], skills: [{ skillName: skill.name, level: 4 }] };
  const backup = { ...DEMO_TEAM_MEMBERS[1], skills: [{ skillName: skill.name, level: 3 }] };
  assert.equal(computeSkillGapMatrix([skill], [expert], rubric)[0].status, 'Mỏng');
  assert.equal(computeSkillGapMatrix([skill], [backup], rubric)[0].status, 'Mỏng');
  assert.equal(computeSkillGapMatrix([skill], [expert, backup], rubric)[0].status, 'Đủ');
  assert.equal(computeSkillGapMatrix([skill], [backup, expert], rubric)[0].bestMemberId, expert.id);
});

test('workload handles fractional capacity and ignores invalid estimates and standby assignments', () => {
  const [first, second] = DEMO_TEAM_MEMBERS;
  const members = [{ ...first, availableHoursPerDay: 0.3 }, second];
  const tasks = [0.1, 0.2].map((effortHours, index) => ({
    ...DEMO_TASKS[index], effortHours, assigneeId: first.id, backupAssigneeId: second.id,
  }));
  const [load, standby] = computeMemberWorkloads(tasks, members, 1);
  assert.equal(load.assignedHours, 0.3);
  assert.equal(load.utilizationPercent, 100);
  assert.equal(load.isOverloaded, false);
  assert.equal(standby.assignedHours, 0);
  assert.equal(computeMemberWorkloads([
    ...tasks, { ...tasks[0], effortHours: -1 }, { ...tasks[0], effortHours: Infinity },
  ], members, NaN)[0].assignedHours, 0.3);
  assert.equal(computeMemberWorkloads(tasks, members, NaN)[0].capacityHours, 0.3);
  assert.equal(computeMemberWorkloads([{ ...tasks[0], effortHours: 0.31 }], members, 1)[0].isOverloaded, true);
});

test('internal deadline compares Vietnamese wall times and explicit offsets in Vietnam time', () => {
  const deadlines = DEMO_ANALYSIS.deadlines.slice(0, 2);
  const suggest = (...times: string[]) => suggestInternalDeadline({
    suggestedInternalDeadline: '',
    deadlines: times.map((datetime, index) => ({ ...deadlines[index], datetime })),
  });
  assert.equal(suggest('ngày 20/12/2026 lúc 0h30', '2026-12-19T19:00:00Z'), '19/12/2026 21:30');
  assert.equal(suggest('20/12/2026 01:00', '2026-12-19T21:00:00+05:00'), '19/12/2026 20:00');
  assert.equal(suggest('29/2/2028 lúc 2:00'), '28/02/2028 23:00');
  assert.equal(suggest('21 giờ ngày 19 tháng 12 năm 2026'), '19/12/2026 18:00');
  for (const invalid of ['29/2/2026 02:00', '19/12 21:00', '19/12/2026', '2026-12-19T24:00:00Z', '2026-12-19T08:00+07:99']) {
    assert.equal(suggest(invalid), 'Trước mốc hạn nộp sớm nhất ít nhất 3 giờ');
  }
});

test('a single explicit deadline supplies a safe internal deadline even if the model suggests a later time', () => {
  const deadline = { ...DEMO_ANALYSIS.deadlines[0], isConflict: false };
  const suggest = (suggestedInternalDeadline: string) => suggestInternalDeadline({
    deadlines: [deadline], suggestedInternalDeadline,
  });
  assert.equal(suggest('19/12/2026 20:30'), '19/12/2026 18:00');
  assert.equal(suggest('19/12/2026 17:30'), '19/12/2026 17:30');
});

test('equivalent spellings of a deadline do not create a conflict', () => {
  const analysis = validateBriefAnalysisPayload({
    ...DEMO_ANALYSIS,
    conflicts: [],
    deadlines: [
      DEMO_ANALYSIS.deadlines[0],
      { ...DEMO_ANALYSIS.deadlines[1], datetime: '2026-12-19T14:00:00Z' },
    ],
  });
  assert.deepEqual(analysis?.conflicts, []);
  assert.equal(analysis?.deadlines.some(({ isConflict }) => isConflict), false);
});

test('execution plans reject dangling and cyclic dependencies and accept references in any order', () => {
  const [first, second] = DEMO_TASKS;
  const validate = (tasks: unknown[]) => validateExecutionPlanPayload({ tasks }, DEMO_TEAM_MEMBERS, DEMO_ANALYSIS.rubric);
  assert.equal(validate([{ ...first, dependencies: ['missing'] }]), null);
  assert.equal(validate([{ ...first, dependencies: [first.id] }]), null);
  assert.equal(validate([{ ...first, dependencies: [second.id] }, second]), null);
  assert.deepEqual(validate([second, first])?.map(({ id }) => id), [second.id, first.id]);
});

test('brief validation assigns AI metadata independently of model-supplied state', () => {
  const analysis = validateBriefAnalysisPayload({
    ...DEMO_ANALYSIS, analyzedAt: 123, dataSourceLabel: 'demo',
    conflicts: [{ ...DEMO_ANALYSIS.conflicts[0], confirmed: true, chosenResolution: 'Tự xác nhận' }],
  });
  assert.equal(analysis?.dataSourceLabel, 'ai');
  assert.equal(typeof analysis?.analyzedAt, 'string');
  assert.equal(analysis?.conflicts[0].confirmed, false);
  assert.equal(analysis?.conflicts[0].chosenResolution, undefined);
});

test('a separate brief conflict does not hide discrepant flagged submission times', () => {
  const analysis = validateBriefAnalysisPayload({
    ...DEMO_ANALYSIS,
    conflicts: [{
      ...DEMO_ANALYSIS.conflicts[0], id: 'conflict-video', field: 'Giới hạn thời lượng video',
    }],
  });
  assert.deepEqual(analysis?.conflicts.map(({ id }) => id), ['conflict-video', 'conflict-deadline']);
});

test('AI plan checks cumulative hours per assignee against the actual planning window', () => {
  const first = { ...DEMO_TASKS[0], effortHours: 2, dependencies: [] };
  const tasks = [first, { ...first, id: 'extra', dependencies: [first.id] }];
  const members = DEMO_TEAM_MEMBERS.map((member) =>
    member.id === first.assigneeId ? { ...member, availableHoursPerDay: 2 } : member
  );
  assert.equal(validateExecutionPlanPayload({ tasks }, members, [], 1.5), null);
  assert.equal(validateExecutionPlanPayload({ tasks }, members, [], 2)?.length, 2);
  const unavailable = members.map((member) =>
    member.id === first.assigneeId ? { ...member, availableHoursPerDay: 0 } : member
  );
  assert.equal(validateExecutionPlanPayload({ tasks: [first] }, unavailable, [], 30), null);
});

test('rubric imports fractions as percentages and keeps partial or tiny percentages intact', () => {
  function weights(values: number[], quotes: string[] = []) {
    const rubric = values.map((weight, index) => ({
      id: String(index), name: 'Criterion ' + index, description: '', weight, sourceQuote: quotes[index],
    }));
    return validateBriefAnalysisPayload({ ...DEMO_ANALYSIS, rubric })?.rubric.map((row) => row.weight);
  }
  assert.deepEqual(weights([0.3, 0.25, 0.2, 0.15, 0.1]), [30, 25, 20, 15, 10]);
  assert.deepEqual(weights([0.29, 0.71]), [29, 71]);
  assert.deepEqual(weights([0.125, 25], ['Điểm 12,5 %', '25%']), [12.5, 25]);
  assert.deepEqual(weights([0.5, 0.5], ['0.5%', '0,5%']), [0.5, 0.5]);
  assert.deepEqual(weights([0.5, 99.5]), [0.5, 99.5]);
  assert.deepEqual(weights([1]), [1]);
  assert.deepEqual(weights([30, 25]), [30, 25]);
});
