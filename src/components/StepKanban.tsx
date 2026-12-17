import { useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, GripVertical } from 'lucide-react';
import type { ExecutionTask, TaskStatus, TeamMember } from '../types/teampilot.ts';
import {
  computeKanbanProgress,
  computeMemberWorkloads,
  evaluateTaskReassignmentWarning,
} from '../utils/teampilotLogic.ts';

interface StepKanbanProps {
  tasks: ExecutionTask[];
  members: TeamMember[];
  planningDays: number;
  onChangeTasks: (tasks: ExecutionTask[]) => void;
  onNextStep: () => void;
}

const TASK_DRAG_TYPE = 'application/x-teampilot-task';

const COLUMNS: Array<{ id: TaskStatus; label: string }> = [
  { id: 'todo', label: 'Cần làm (Todo)' },
  { id: 'doing', label: 'Đang làm (Doing)' },
  { id: 'done', label: 'Hoàn thành (Done)' },
];

export function StepKanban({
  tasks,
  members,
  planningDays,
  onChangeTasks,
  onNextStep,
}: StepKanbanProps) {
  const [memberFilter, setMemberFilter] = useState<string>('all');

  const progress = computeKanbanProgress(tasks);
  const workloads = computeMemberWorkloads(tasks, members, planningDays);

  const visibleTasks =
    memberFilter === 'all'
      ? tasks
      : tasks.filter((t) => t.assigneeId === memberFilter);

  const moveTask = (taskId: string, nextStatus: TaskStatus) => {
    onChangeTasks(
      tasks.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t))
    );
  };

  const getMemberName = (id: string) =>
    members.find((m) => m.id === id)?.name.replace(' (Giả lập)', '') ?? 'Chưa gán';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              <span className="font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
                {progress.doneEffort}h / {progress.totalEffort}h
              </span>{' '}
              công việc đã hoàn thành
            </span>
            <span aria-hidden="true">·</span>
            <span>Tự động lưu trên trình duyệt</span>
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Kanban tiến độ thực hiện
          </h1>
        </div>
        <button
          type="button"
          onClick={onNextStep}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
        >
          <span>Checklist nộp bài</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Weighted progress + member filter */}
      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-12 lg:items-center">
        <div className="space-y-2 lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tiến độ chung (tính theo giờ công hoàn thành)
            </span>
            <span className="font-mono text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
              {progress.progressPercent}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full bg-blue-500 transition-all"
              style={{ width: `${progress.progressPercent}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
            <span>Todo: {progress.todoCount}</span>
            <span aria-hidden="true">·</span>
            <span>Doing: {progress.doingCount}</span>
            <span aria-hidden="true">·</span>
            <span>Done: {progress.doneCount}</span>
          </div>
        </div>

        <div className="lg:col-span-5 lg:pl-4">
          <label htmlFor="kanban-member-filter" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Lọc theo thành viên
          </label>
          <select
            id="kanban-member-filter"
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="all">Tất cả thành viên ({tasks.length} task)</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({tasks.filter((t) => t.assigneeId === m.id).length} task)
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Per-member load bars */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {workloads.map((w) => (
          <div
            key={w.memberId}
            className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-slate-900 dark:text-slate-100">{w.memberName}</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  w.isOverloaded
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {w.assignedHours}/{w.capacityHours}h
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full ${w.isOverloaded ? 'bg-red-500' : 'bg-emerald-500'}`}
                style={{ width: `${Math.min(100, w.utilizationPercent)}%` }}
              />
            </div>
          </div>
        ))}
      </section>

      {/* 3 Columns */}
      <div className="grid gap-4 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const colTasks = visibleTasks.filter((t) => t.status === col.id);
          return (
            <section
              key={col.id}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes(TASK_DRAG_TYPE)) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                }
              }}
              onDrop={(e) => {
                const taskId = e.dataTransfer.getData(TASK_DRAG_TYPE);
                if (taskId) {
                  e.preventDefault();
                  moveTask(taskId, col.id);
                }
              }}
              aria-label={col.label}
              className="flex min-h-[340px] flex-col rounded-xl border border-slate-200 bg-slate-100/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{col.label}</h2>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {colTasks.length}
                </span>
              </div>

              <div className="flex-1 space-y-3">
                {colTasks.map((task) => {
                  const warn = evaluateTaskReassignmentWarning(
                    task,
                    tasks,
                    members,
                    planningDays
                  );
                  const hasWarn = warn.messages.length > 0;

                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData(TASK_DRAG_TYPE, task.id);
                      }}
                      className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/90"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {task.linkedRubricName} ({task.linkedRubricWeight}%) ·{' '}
                          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{task.effortHours}h</span>
                        </div>
                        <GripVertical
                          className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-600"
                          aria-hidden="true"
                        />
                      </div>

                      <div className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                        {task.title}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <span>
                          Phụ trách:{' '}
                          <strong className="text-slate-900 dark:text-slate-100">
                            {getMemberName(task.assigneeId)}
                          </strong>
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Dự phòng: {getMemberName(task.backupAssigneeId)}
                        </span>
                      </div>

                      {hasWarn && (
                        <div className="flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                          <span>
                            {warn.messages.join(' ')}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                        <button
                          type="button"
                          disabled={col.id === 'todo'}
                          onClick={() =>
                            moveTask(task.id, col.id === 'done' ? 'doing' : 'todo')
                          }
                          aria-label={`Chuyển "${task.title}" sang bước trước`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <ArrowLeft className="h-3 w-3" />
                          <span>Lùi</span>
                        </button>
                        <button
                          type="button"
                          disabled={col.id === 'done'}
                          onClick={() =>
                            moveTask(task.id, col.id === 'todo' ? 'doing' : 'done')
                          }
                          aria-label={`Chuyển "${task.title}" sang bước tiếp theo`}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-40 dark:border-blue-700/80 dark:bg-blue-950/70 dark:text-blue-200 dark:hover:bg-blue-900/70 whitespace-nowrap"
                        >
                          <span>{col.id === 'todo' ? 'Bắt đầu' : 'Hoàn thành'}</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {colTasks.length === 0 && (
                  <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    Chưa có công việc ở cột này.
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
