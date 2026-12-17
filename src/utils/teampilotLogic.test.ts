import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSkillGapMatrix,
  computeMemberWorkloads,
  evaluateTaskReassignmentWarning,
  computeKanbanProgress,
  evaluateSubmissionReadiness,
  validateBriefAnalysisPayload,
  validateExecutionPlanPayload,
} from './teampilotLogic.ts';
import {
  DEMO_ANALYSIS,
  DEMO_TEAM_MEMBERS,
  DEMO_TASKS,
  DEMO_SUBMISSION_CHECKLIST,
} from '../data/demoHackHustly.ts';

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
  assert.equal(initialReadiness.requiredIncomplete, 3);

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
    competitionName: 'Test Hack',
    rubric: [{ id: 'r1', name: 'Feasibility', weight: 50, description: 'Tech' }],
    deliverables: [{ id: 'd1', title: 'App', requirement: 'Live URL' }],
    requiredSkills: [{ id: 's1', name: 'React', requiredLevel: 4, linkedRubricIds: ['r1'], linkedRubricNames: ['Feasibility'] }],
  });
  assert.ok(validBrief);
  assert.equal(validBrief.competitionName, 'Test Hack');

  assert.equal(validateExecutionPlanPayload({ tasks: [] }, DEMO_TEAM_MEMBERS, DEMO_ANALYSIS.rubric), null);
  const validPlan = validateExecutionPlanPayload(
    {
      tasks: [
        {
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
