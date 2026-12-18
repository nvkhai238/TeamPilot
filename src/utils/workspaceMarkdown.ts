import type { TaskStatus, TeamPilotWorkspaceState } from '../types/teampilot.ts';
import { CHECKLIST_STATUS_LABELS, computeKanbanProgress } from './teampilotLogic.ts';

const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'Cần làm',
  doing: 'Đang làm',
  done: 'Hoàn thành',
};

function inlineMarkdown(value: string): string {
  return value.replace(/\s+/g, ' ').trim().replace(/[\\`*_{}\[\]()<>#!|~]/g, '\\$&');
}

export function buildWorkspaceMarkdown({
  analysis, members, tasks, submissionChecklist, internalDeadline, isDemoMode, planSource,
}: Pick<TeamPilotWorkspaceState, 'analysis' | 'members' | 'tasks' | 'submissionChecklist' | 'internalDeadline' | 'isDemoMode' | 'planSource'>): string {
  const nameById = new Map(members.map(({ id, name }) => [id, inlineMarkdown(name)]));
  const titleById = new Map(tasks.map(({ id, title }) => [id, inlineMarkdown(title)]));
  const memberName = (id: string) => nameById.get(id) || 'Chưa gán';
  const progress = computeKanbanProgress(tasks);
  const lines = [`# ${inlineMarkdown(analysis?.competitionName || 'Hustly TeamPilot')}`, ''];
  if (isDemoMode || planSource === 'demo') lines.push('Dữ liệu giả lập', '');
  else if (members.some((member) => member.isSynthetic)) lines.push('Có thành viên giả lập', '');
  if (internalDeadline.trim()) lines.push(`Hạn nội bộ: ${inlineMarkdown(internalDeadline)}`, '');
  lines.push('## Kế hoạch thực thi', '',
    `Tiến độ: ${progress.progressPercent}% (${progress.doneEffort}/${progress.totalEffort} giờ)`, '');
  if (!tasks.length) lines.push('Chưa có công việc.', '');
  for (const task of [...tasks].sort((a, b) => b.linkedRubricWeight - a.linkedRubricWeight)) {
    lines.push(
      `### ${titleById.get(task.id)}`, '',
      inlineMarkdown(task.description), '',
      `- Trạng thái: ${TASK_STATUS_LABELS[task.status]} · ${task.effortHours} giờ`,
      `- Người làm chính: ${memberName(task.assigneeId)}`,
      `- Người dự phòng: ${memberName(task.backupAssigneeId)}`,
      `- Mốc: ${inlineMarkdown(task.milestone)}`,
      `- Rubric: ${inlineMarkdown(task.linkedRubricName)} (${task.linkedRubricWeight}%)`,
      `- Vì sao chọn người này: ${task.assignmentChangedManually
        ? 'Đội đã chỉnh phân công.' : inlineMarkdown(task.assignmentReason.summary)}`,
    );
    if (task.dependencies.length) {
      lines.push(`- Phụ thuộc: ${task.dependencies.map((id) => titleById.get(id) ?? inlineMarkdown(id)).join(', ')}`);
    }
    if (task.acceptanceCriteria.length) {
      lines.push('- Tiêu chí nghiệm thu:', ...task.acceptanceCriteria.map((item) => `  - ${inlineMarkdown(item)}`));
    }
    lines.push('');
  }

  lines.push('## Danh sách kiểm tra sản phẩm nộp bài', '', 'Trạng thái xác nhận do thành viên cập nhật thủ công.', '');
  for (const conflict of analysis?.conflicts ?? []) {
    lines.push(`- ${inlineMarkdown(conflict.field)} · ${conflict.confirmed ? 'Đã xác nhận hướng xử lý' : 'Chờ xác nhận'}`);
  }
  if (analysis?.conflicts.length) lines.push('');
  if (!submissionChecklist.length) lines.push('Chưa có hạng mục.');
  for (const item of submissionChecklist) {
    lines.push(
      `- [${item.status === 'User-confirmed' ? 'x' : ' '}] ${inlineMarkdown(item.deliverableTitle)} · ${CHECKLIST_STATUS_LABELS[item.status]} · ${item.optional ? 'Tùy chọn' : 'Bắt buộc'}`,
      `  - Yêu cầu: ${inlineMarkdown(item.requirement)}`,
      `  - Phụ trách: ${memberName(item.ownerMemberId)}`,
    );
    if (item.evidenceUrlOrNote.trim()) lines.push(`  - Ghi chú: ${inlineMarkdown(item.evidenceUrlOrNote)}`);
  }

  if (analysis) {
    const citations: string[] = [];
    const cite = (label: string, quote?: string, page?: number | null) => {
      if (quote && page) citations.push(`- ${inlineMarkdown(label)}: ${inlineMarkdown(quote)} · tr. ${page}`);
    };
    analysis.rubric.forEach((item) => cite(item.name, item.sourceQuote, item.sourcePage));
    analysis.deliverables.forEach((item) => cite(item.title, item.sourceQuote, item.sourcePage));
    analysis.deadlines.forEach((item) => cite(item.label, item.sourceQuote, item.sourcePage));
    analysis.requiredSkills.forEach((item) => cite(item.name, item.sourceQuote, item.sourcePage));
    analysis.objectives.forEach((text, i) => cite(text, analysis.objectiveSourceQuotes?.[i], analysis.objectiveSourcePages?.[i]));
    analysis.rules.forEach((text, i) => cite(text, analysis.ruleSourceQuotes?.[i], analysis.ruleSourcePages?.[i]));
    if (citations.length) lines.push('', '## Nguồn từ PDF', '', ...citations);
  }
  return `${lines.join('\n').trimEnd()}\n`;
}
