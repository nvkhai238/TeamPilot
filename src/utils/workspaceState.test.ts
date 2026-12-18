import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState, createEmptyState, restoreWorkspace, serializeWorkspace, updateWorkspaceAnalysis, updateWorkspaceMembers } from './workspaceState.ts';
import { computeKanbanProgress } from './teampilotLogic.ts';

test('workspace restores valid AI traces and drops malformed ones without losing results', () => {
  const state = { ...createDemoState(), isDemoMode: false };
  const trace = {
    steps: [{ provider: 'Gemini', model: 'stub', keyIndex: 1, status: 200, latencyMs: 12, jsonFallback: false, outcome: 'ok' }],
    totalMs: 15,
    finalProvider: 'Gemini',
    finalModel: 'stub',
    attempts: [{ attempt: 1, validation: 'passed' }],
    usedFallback: false,
  } as const;
  const restored = restoreWorkspace(JSON.stringify({
    ...state, aiTraces: { analysis: trace, tasks: { ...trace, steps: [null] } },
  }), false);
  assert.deepEqual(restored.aiTraces, { analysis: trace });
  assert.deepEqual(restored.analysis, state.analysis);
  assert.deepEqual(restoreWorkspace(serializeWorkspace(restored), false).aiTraces, { analysis: trace });
  assert.deepEqual(restoreWorkspace(JSON.stringify({ ...state, aiTraces: undefined }), false).aiTraces, {});
});

test('demo initializes once, persists Kanban and checklist changes, and can be reset', () => {
  const demo = restoreWorkspace(null, true);
  assert.equal(demo.activeStep, 'analysis');
  assert.equal(demo.isDemoMode, true);
  assert.deepEqual(demo.analysis?.rubric.map((item) => item.weight), [25, 20, 20, 15, 10, 10]);
  assert.equal(demo.members.length, 4);
  assert.ok(demo.members.every((member) => member.isSynthetic));
  assert.deepEqual(demo.submissionChecklist.filter((item) => item.id.startsWith('sub-')).map(({ requirement }) => requirement),
    demo.analysis?.deliverables.map(({ requirement }) => requirement));

  demo.activeStep = 'kanban';
  demo.tasks[1].status = 'done';
  demo.submissionChecklist[0].status = 'User-confirmed';
  demo.uploadedFileName = 'booklet.pdf';
  const saved = restoreWorkspace(serializeWorkspace(demo), true);
  assert.equal(saved.activeStep, 'kanban');
  assert.equal(computeKanbanProgress(saved.tasks).progressPercent, 40);
  assert.equal(saved.submissionChecklist[0].status, 'User-confirmed');
  assert.equal(saved.uploadedFileName, null);

  const reset = restoreWorkspace(serializeWorkspace(createEmptyState()), true);
  assert.equal(reset.activeStep, 'import');
  assert.equal(reset.isDemoMode, false);
  assert.equal(reset.tasks.length, 0);
  assert.equal(createDemoState().tasks[1].status, 'doing');
});

test('workspace brief edits update the checklist, current task priorities and automatic deadline', () => {
  const state = createDemoState();
  const brief = state.analysis!;
  const updated = {
    ...brief,
    deliverables: brief.deliverables.slice(1),
    rubric: brief.rubric.map((item) => item.id === 'rubric-feasibility' ? { ...item, name: 'Khả thi', weight: 30 } : item),
    deadlines: brief.deadlines.map((item, index) => index === 0 ? { ...item, datetime: '19/12/2026 20:00' } : item),
  };
  const result = updateWorkspaceAnalysis(state, updated);
  assert.equal(result.submissionChecklist.length, 6);
  assert.equal(result.submissionChecklist[1].status, 'Missing');
  assert.equal(result.tasks[0].linkedRubricWeight, 30);
  assert.equal(result.tasks[0].linkedRubricName, 'Khả thi');
  assert.equal(result.tasks[0].status, 'done');
  assert.equal(result.internalDeadline, '19/12/2026 17:00');
  assert.equal(updateWorkspaceAnalysis({ ...state, internalDeadline: 'Hạn riêng của đội' }, updated).internalDeadline, 'Hạn riêng của đội');
});

test('member edits retain task progress and persist goals and plan review across reloads', () => {
  const original = createDemoState();
  const legacy = JSON.stringify(original, (key, value) => ['goal', 'planNeedsReview'].includes(key) ? undefined : value);
  const state = restoreWorkspace(legacy, false);
  assert.equal(state.planNeedsReview, false);
  const members = state.members.map((member) => ({ ...member, goal: 'Thuyết trình', availableHoursPerDay: 0 }));
  const edited = updateWorkspaceMembers(state, members);
  const saved = restoreWorkspace(serializeWorkspace(edited), false);
  assert.equal(saved.planNeedsReview, true);
  assert.deepEqual(saved.tasks, state.tasks);
  assert.deepEqual(saved.members, members);
  assert.equal(updateWorkspaceMembers({ ...state, tasks: [] }, members).planNeedsReview, false);
});

test('unreadable saved workspaces fall back to the import step', () => {
  assert.equal(restoreWorkspace('invalid json', false).activeStep, 'import');
  assert.equal(restoreWorkspace('{"activeStep":"kanban","tasks":null}', false).activeStep, 'import');
});

test('saved workspaces reopen at the step that supplies missing navigation prerequisites', () => {
  const state = createDemoState('kanban');
  state.tasks = [];
  assert.equal(restoreWorkspace(serializeWorkspace(state), false).activeStep, 'plan');

  state.activeStep = 'skillgap';
  state.members = [];
  assert.equal(restoreWorkspace(serializeWorkspace(state), false).activeStep, 'team');
});

test('saved workspaces with broken nested records return safely to import', () => {
  const state = createDemoState();
  for (const patch of [{ analysis: {} }, { members: [{ id: 'broken' }] }, { submissionChecklist: [null] }]) {
    assert.deepEqual(restoreWorkspace(JSON.stringify({ ...state, ...patch }), false), createEmptyState());
  }
});

test('editing a sole deadline refreshes the automatic target without overwriting the manual target', () => {
  const state = createDemoState();
  const brief = {
    ...state.analysis!,
    deadlines: [{ ...state.analysis!.deadlines[0], isConflict: false }],
    suggestedInternalDeadline: '19/12/2026 18:00',
  };
  const updated = { ...brief, deadlines: [{ ...brief.deadlines[0], datetime: '19/12/2026 23:00' }] };
  const automatic = updateWorkspaceAnalysis({ ...state, analysis: brief, internalDeadline: brief.suggestedInternalDeadline }, updated);
  assert.equal(automatic.internalDeadline, '19/12/2026 20:00');
  const manual = updateWorkspaceAnalysis({ ...state, analysis: brief, internalDeadline: 'Hạn riêng' }, updated);
  assert.equal(manual.internalDeadline, 'Hạn riêng');
});

test('submission rules survive reload, deduplicate and reopen after editing', () => {
  const state = createDemoState();
  const rule = 'Chia sẻ thư mục Drive cho ban giám khảo.';
  const analysis = { ...state.analysis!, ruleSourceQuotes: undefined, rules: [rule, rule, 'Tối đa bốn thành viên.', 'Nộp slide (tùy chọn).'] };
  const updated = updateWorkspaceAnalysis(state, analysis);
  const rules = updated.submissionChecklist.filter((item) => item.id.startsWith('rule-'));
  assert.deepEqual(rules.map((item) => item.optional), [false, true]);
  rules[0].status = 'User-confirmed';
  const restored = restoreWorkspace(serializeWorkspace(updated), false);
  assert.equal(restored.submissionChecklist.find((item) => item.requirement === rule)?.status, 'User-confirmed');
  const edited = updateWorkspaceAnalysis(restored, { ...analysis, rules: ['Nộp bản PDF qua form.'] });
  assert.equal(edited.submissionChecklist.at(-1)?.status, 'Not verified');
  assert.equal(edited.submissionChecklist.length, analysis.deliverables.length + 1);
});

test('legacy AI fractions migrate with tasks and risk scores, then manual percentages persist', () => {
  const state = createDemoState();
  const analysis = state.analysis!;
  analysis.dataSourceLabel = 'ai';
  analysis.rubric = analysis.rubric.map((row) => ({ ...row, weight: row.weight / 100 }));
  state.tasks[0].linkedRubricWeight = 0.25;
  state.skillGaps = [];
  const restored = restoreWorkspace(JSON.stringify(state), false);
  assert.deepEqual(restored.analysis?.rubric.map((item) => item.weight), [25, 20, 20, 15, 10, 10]);
  assert.equal(restored.tasks[0].linkedRubricWeight, 25);
  assert.equal(restored.tasks[0].status, 'done');
  assert.ok(restored.skillGaps.some((gap) => gap.rubricPointsAtRisk >= 10));
  const edited = updateWorkspaceAnalysis(restored, analysis);
  assert.equal(restoreWorkspace(serializeWorkspace(edited), false).analysis?.rubric[0].weight, 0.25);
});
