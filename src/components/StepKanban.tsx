import { useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, GripVertical } from 'lucide-react';
import { MemberWorkloadCard } from './MemberWorkloadCard.tsx';
import { ProgressBar } from './ProgressBar.tsx';
import { StepFooterNav } from './StepFooterNav.tsx';
import { StepHeader } from './StepHeader.tsx';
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
  onBackStep?: () => void;
  onNextStep: () => void;
}

const TASK_DRAG_TYPE = 'application/x-teampilot-task';

const COLUMNS: Array<{ id: TaskStatus; label: string; dotClass: string }> = [
  { id: 'todo', label: 'Cần làm (Todo)', dotClass: 'bg-slate-400 dark:bg-slate-500' },
  { id: 'doing', label: 'Đang làm (Doing)', dotClass: 'bg-blue-500 dark:bg-blue-400' },
  { id: 'done', label: 'Hoàn thành (Done)', dotClass: 'bg-emerald-500 dark:bg-emerald-400' },
];

export function StepKanban({
  tasks,
  members,
  planningDays,
  onChangeTasks,
  onBackStep,
  onNextStep,
}: StepKanbanProps) {
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);

  const progress = computeKanbanProgress(tasks);
  const workloads = computeMemberWorkloads(tasks, members, planningDays);

  const visibleTasks =
    memberFilter === 'all'
      ? tasks
      : tasks.filter((t) => t.assigneeId === memberFilter);

  const moveTask = (taskId: string, nextStatus: TaskStatus, focusCard = false) => {
    onChangeTasks(
      tasks.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t))
    );
    if (focusCard) requestAnimationFrame(() => document.getElementById(`kanban-${taskId}`)?.focus());
  };

  const getMemberName = (id: string) =>
    members.find((m) => m.id === id)?.name.replace(' (Giả lập)', '') ?? 'Chưa gán';

  return (
    <div className="space-y-6">
      <StepHeader title="Kanban tiến độ" description={`${progress.doneEffort} / ${progress.totalEffort} giờ công đã hoàn thành`}>
        <button type="button" onClick={onNextStep} className="action-primary">
          Mở checklist nộp bài <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </StepHeader>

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
          <ProgressBar
            ariaLabel="Tiến độ hoàn thành theo giờ công"
            value={progress.progressPercent}
            max={100}
            className="h-2.5 w-full"
          />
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
            <option value="all">Tất cả thành viên ({tasks.length} việc)</option>
            {workloads.map(({ memberId, memberName, taskCount }) => (
              <option key={memberId} value={memberId}>
                {memberName} ({taskCount} việc)
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Per-member load bars */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {workloads.map((workload) => (
          <MemberWorkloadCard key={workload.memberId} workload={workload} compact />
        ))}
      </section>

      {/* 3 Columns */}
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const colTasks = visibleTasks.filter((t) => t.status === col.id);
          const isDropTarget = dragOverCol === col.id;
          return (
            <section
              key={col.id}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes(TASK_DRAG_TYPE)) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverCol !== col.id) setDragOverCol(col.id);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverCol((prev) => (prev === col.id ? null : prev));
                }
              }}
              onDrop={(e) => {
                setDragOverCol(null);
                const taskId = e.dataTransfer.getData(TASK_DRAG_TYPE);
                if (taskId) {
                  e.preventDefault();
                  moveTask(taskId, col.id);
                }
              }}
              aria-label={col.label}
              className={`flex min-w-0 flex-col rounded-xl border p-3 transition-colors md:min-h-80 xl:p-4 ${
                isDropTarget
                  ? 'border-2 border-dashed border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/40'
                  : 'border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900/60'
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <span className={`size-2 rounded-full ${col.dotClass}`} aria-hidden="true" />
                  {col.label}
                </h2>
                <span className="rounded-md bg-white/80 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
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
                      id={`kanban-${task.id}`}
                      tabIndex={-1}
                      role="group"
                      aria-label={`${task.title} · ${col.label}`}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData(TASK_DRAG_TYPE, task.id);
                      }}
                      onDragEnd={() => setDragOverCol(null)}
                      className="cursor-grab space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs transition-all hover:border-slate-300 hover:shadow-sm active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-800 dark:bg-slate-950/90 dark:hover:border-slate-700 dark:focus-visible:outline-blue-400"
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

                      <h3 className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                        {task.title}
                      </h3>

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

                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                        {col.id !== 'todo' && (
                          <button type="button" onClick={() => moveTask(task.id, col.id === 'done' ? 'doing' : 'todo', true)}
                            aria-label={`Lùi “${task.title}” về ${col.id === 'done' ? 'Đang làm' : 'Cần làm'}`}
                            className="inline-flex min-h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            <ArrowLeft className="size-3" aria-hidden="true" />
                            Lùi
                          </button>
                        )}
                        {col.id !== 'done' && (
                          <button type="button" onClick={() => moveTask(task.id, col.id === 'todo' ? 'doing' : 'done', true)}
                            aria-label={`${col.id === 'todo' ? 'Bắt đầu' : 'Hoàn thành'} “${task.title}”`}
                            className="inline-flex min-h-8 items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-sm font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-700/80 dark:bg-blue-950/70 dark:text-blue-200 dark:hover:bg-blue-900/70">
                            {col.id === 'todo' ? 'Bắt đầu' : 'Hoàn thành'}
                            <ArrowRight className="size-3" aria-hidden="true" />
                          </button>
                        )}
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

      <StepFooterNav
        backLabel="Quay lại kế hoạch"
        onBack={onBackStep}
        nextLabel="Mở checklist nộp bài"
        onNext={onNextStep}
      />
    </div>
  );
}
