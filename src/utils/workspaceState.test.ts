import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState, createEmptyState, restoreWorkspace, serializeWorkspace } from './workspaceState.ts';
import { computeKanbanProgress } from './teampilotLogic.ts';

test('demo initializes once, persists Kanban and checklist changes, and can be reset', () => {
  const demo = restoreWorkspace(null, true);
  assert.equal(demo.activeStep, 'analysis');
  assert.equal(demo.isDemoMode, true);
  assert.deepEqual(demo.analysis?.rubric.map((item) => item.weight), [25, 20, 20, 15, 10, 10]);
  assert.equal(demo.members.length, 4);
  assert.ok(demo.members.every((member) => member.isSynthetic));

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

test('unreadable saved workspaces fall back to the import step', () => {
  assert.equal(restoreWorkspace('invalid json', false).activeStep, 'import');
  assert.equal(restoreWorkspace('{"activeStep":"kanban","tasks":null}', false).activeStep, 'import');
});
