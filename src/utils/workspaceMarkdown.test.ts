import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState } from './workspaceState.ts';
import { buildWorkspaceMarkdown } from './workspaceMarkdown.ts';

test('Markdown exports the latest plan and manual checklist with safe inline text', () => {
  const state = createDemoState();
  state.tasks[0].assigneeId = 'mem-ha';
  state.tasks[0].backupAssigneeId = 'mem-vy';
  state.tasks[0].status = 'doing';
  state.submissionChecklist[0].status = 'User-confirmed';
  state.submissionChecklist[0].evidenceUrlOrNote = 'Đã kiểm tra\n# <script>';
  state.internalDeadline = '19/12/2026 17:00';

  const markdown = buildWorkspaceMarkdown(state);
  assert.match(markdown, /^# HACK@HUSTLY 2026/m);
  assert.match(markdown, /Dữ liệu giả lập/);
  assert.match(markdown, /19\/12\/2026 17:00/);
  assert.match(markdown, /Người làm chính: Thanh Hà/);
  assert.match(markdown, /Người dự phòng: Thảo Vy/);
  assert.match(markdown, /Đang làm · 6 giờ/);
  assert.match(markdown, /Phụ thuộc: Xây backend phân tích đề/);
  assert.match(markdown, /- \[x\] Public Prototype.*Đã xác nhận/);
  assert.match(markdown, /- \[ \] Video Demo.*Thiếu/);
  assert.match(markdown, /- \[ \] Founder Memo.*Chưa xác minh/);
  assert.ok(!markdown.includes('\n# <script>'));
  assert.ok(!markdown.includes('<script>'));
});

test('Markdown includes page references only alongside their escaped source quotes', () => {
  const state = createDemoState();
  assert.doesNotMatch(buildWorkspaceMarkdown(state), /tr\. \d+/);
  const analysis = state.analysis!;
  analysis.rubric[0].sourceQuote = 'Score <25%>';
  analysis.rubric[0].sourcePage = 2;
  analysis.rules = ['Submit', 'Present'];
  analysis.ruleSourceQuotes = ['Submit online', 'Present live'];
  analysis.ruleSourcePages = [null, 5];
  const markdown = buildWorkspaceMarkdown(state);
  assert.match(markdown, /Score \\<25%\\>.*tr\. 2/);
  assert.match(markdown, /Present live.*tr\. 5/);
  assert.doesNotMatch(markdown, /Submit online.*tr\./);
});

test('Markdown handles an empty plan and checklist', () => {
  const state = createDemoState();
  const result = buildWorkspaceMarkdown({ ...state, tasks: [], submissionChecklist: [] });
  assert.match(result, /Chưa có công việc/);
  assert.match(result, /Chưa có hạng mục/);
});
