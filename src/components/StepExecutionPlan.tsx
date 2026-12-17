import { AlertTriangle, ArrowRight, CheckCircle2, Info, Loader2, RefreshCw } from 'lucide-react';
import type { ExecutionTask, TeamMember } from '../types/teampilot.ts';
import {
  computeMemberWorkloads,
  evaluateBackupAssignmentWarning,
  evaluateTaskReassignmentWarning,
} from '../utils/teampilotLogic.ts';

interface StepExecutionPlanProps {
  tasks: ExecutionTask[];
  members: TeamMember[];
  planningDays: number;
  planSource: 'ai' | 'demo' | null;
  isGeneratingAi: boolean;
  aiError: string | null;
  onFallbackToDemo?: () => void;
  onChangeTasks: (tasks: ExecutionTask[]) => void;
  onRegenerateWithAi: () => void;
  onNextStep: () => void;
}

export function StepExecutionPlan({
  tasks,
  members,
  planningDays,
  planSource,
  isGeneratingAi,
  aiError,
  onFallbackToDemo,
  onChangeTasks,
  onRegenerateWithAi,
  onNextStep,
}: StepExecutionPlanProps) {
  const workloads = computeMemberWorkloads(tasks, members, planningDays);
  const sortedTasks = [...tasks].sort(
    (a, b) => (b.linkedRubricWeight || 0) - (a.linkedRubricWeight || 0)
  );

  const handleAssigneeChange = (taskId: string, newAssigneeId: string) => {
    onChangeTasks(
      tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextBackup = t.backupAssigneeId === newAssigneeId ? t.assigneeId : t.backupAssigneeId;
        return {
          ...t,
          assigneeId: newAssigneeId,
          backupAssigneeId: nextBackup,
          assignmentChangedManually: true,
        };
      })
    );
  };

  const handleBackupChange = (taskId: string, newBackupId: string) => {
    onChangeTasks(
      tasks.map((t) => (t.id === taskId ? { ...t, backupAssigneeId: newBackupId } : t))
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Nguồn kế hoạch:{' '}
              {planSource === 'ai'
                ? 'AI tạo theo trọng số rubric'
                : planSource === 'demo' ? 'Dữ liệu giả lập HACK@HUSTLY' : 'Chưa có kế hoạch'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Ưu tiên theo trọng số rubric từ cao xuống thấp</span>
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Kế hoạch thực thi & Phân công có giải thích
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRegenerateWithAi}
            disabled={isGeneratingAi}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            {isGeneratingAi ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>{tasks.length ? 'Tạo lại bằng AI' : 'Tạo kế hoạch bằng AI'}</span>
          </button>
          <button
            type="button"
            onClick={onNextStep}
            disabled={!tasks.length}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 dark:hover:bg-blue-500 whitespace-nowrap"
          >
            <span>Mở Kanban tiến độ</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {aiError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-4 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <span className="font-semibold text-red-900 dark:text-red-100">Lỗi khi tạo kế hoạch bằng AI: </span>
            {aiError}
            {onFallbackToDemo && (
              <button type="button" onClick={onFallbackToDemo} className="mt-2 block font-semibold underline">
                Dùng dữ liệu giả lập HACK@HUSTLY thay cho đề và đội hiện tại
              </button>
            )}
          </div>
        </div>
      )}

      {/* Per-member workload overview */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            Tải công việc theo thành viên ({planningDays} ngày thực hiện)
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Đổi người làm bên dưới để xem cảnh báo quá tải hoặc lệch kỹ năng theo thời gian thực
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {workloads.map((w) => (
            <div
              key={w.memberId}
              className={`rounded-lg border p-3.5 ${
                w.isOverloaded
                  ? 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/45'
                  : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-slate-900 dark:text-slate-100">{w.memberName}</span>
                <span
                  className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                    w.isOverloaded
                      ? 'text-red-700 dark:text-red-300'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {w.assignedHours}h / {w.capacityHours}h
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full transition-all ${
                    w.isOverloaded
                      ? 'bg-red-500'
                      : w.utilizationPercent >= 85
                      ? 'bg-amber-500'
                      : 'bg-blue-500'
                  }`}
                  style={{ width: `${Math.min(100, w.utilizationPercent)}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums">{w.taskCount} việc</span>
                <span
                  className={`font-mono tabular-nums ${
                    w.isOverloaded ? 'font-semibold text-red-700 dark:text-red-300' : ''
                  }`}
                >
                  {w.isOverloaded ? `Quá tải (${w.utilizationPercent}%)` : `${w.utilizationPercent}%`}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Task cards */}
      <div className="space-y-4">
        {sortedTasks.map((task, idx) => {
          const warning = evaluateTaskReassignmentWarning(
            task,
            tasks,
            members,
            planningDays
          );
          const warnings = [...warning.messages, ...evaluateBackupAssignmentWarning(task, tasks, members, planningDays)];
          const hasWarning = warnings.length > 0;
          const assignee = members.find((member) => member.id === task.assigneeId);

          return (
            <article
              key={task.id}
              className={`space-y-4 rounded-xl border bg-white p-5 dark:bg-slate-900 ${
                hasWarning
                  ? 'border-amber-300 dark:border-amber-700/80'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-3xl space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                      Ưu tiên #{idx + 1}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Rubric: {task.linkedRubricName} ({task.linkedRubricWeight}%)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Thời lượng: {task.effortHours}h
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{task.milestone}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">{task.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{task.description}</p>
                </div>

                {/* Assignee & Backup selectors */}
                <div className="grid gap-2.5 sm:grid-cols-2 lg:w-[360px] shrink-0">
                  <div>
                    <label
                      htmlFor={`assignee-${task.id}`}
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Người làm chính
                    </label>
                    <select
                      id={`assignee-${task.id}`}
                      value={task.assigneeId}
                      onChange={(e) => handleAssigneeChange(task.id, e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {!assignee && <option value="" disabled>Chưa gán</option>}
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor={`backup-${task.id}`}
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Người dự phòng
                    </label>
                    <select
                      id={`backup-${task.id}`}
                      value={task.backupAssigneeId === task.assigneeId ? '' : task.backupAssigneeId}
                      onChange={(e) => handleBackupChange(task.id, e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <option value="">Chưa gán</option>
                      {members.filter((m) => m.id !== task.assigneeId).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {hasWarning && (
                <div
                  role="alert"
                  className="space-y-1 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/55 dark:text-red-200"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-red-900 dark:text-red-100">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                    <span>Cảnh báo phân công hiện tại</span>
                  </div>
                  <ul className="list-disc space-y-0.5 pl-5">
                    {warnings.map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid gap-4 border-t border-slate-200 pt-4 dark:border-slate-800 lg:grid-cols-12">
                {/* "Vì sao chọn người này" */}
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60 lg:col-span-7">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Info className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Vì sao chọn người này</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {task.assignmentChangedManually
                      ? assignee ? 'Đội đã đổi người phụ trách.' : 'Đội cần chọn người phụ trách.'
                      : `Đề xuất ban đầu: ${task.assignmentReason.summary}`}
                  </p>
                  <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <div>
                      <span className="font-medium text-slate-900 dark:text-slate-100">Kỹ năng: </span>
                      {task.requiredSkillName} · {warning.memberSkillLevel}/5 (cần {warning.requiredSkillLevel}/5)
                    </div>
                    <div>
                      <span className="font-medium text-slate-900 dark:text-slate-100">Quỹ giờ & Tải: </span>
                      {assignee
                        ? `${assignee.availableHoursPerDay}h/ngày · ${warning.assigneeAssignedHours}h / ${warning.assigneeCapacityHours}h`
                        : 'Chưa có người phụ trách'}
                    </div>
                  </div>
                  {!task.assignmentChangedManually && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {task.assignmentReason.skillMatch} · {task.assignmentReason.availableHoursNote} · {task.assignmentReason.workloadNote}
                    </p>
                  )}
                </div>

                {/* Acceptance criteria & dependencies */}
                <div className="space-y-2 lg:col-span-5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Tiêu chí nghiệm thu (Acceptance Criteria)
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {task.acceptanceCriteria.map((ac, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{ac}</span>
                      </li>
                    ))}
                  </ul>
                  {task.dependencies.length > 0 && (
                    <div className="pt-1 text-xs text-slate-500 dark:text-slate-400">
                      Phụ thuộc task:{' '}
                      <span className="font-mono text-slate-700 dark:text-slate-300">{task.dependencies.join(', ')}</span>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
