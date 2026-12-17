import type { MemberWorkloadSummary } from '../types/teampilot.ts';

export function MemberWorkloadCard({ workload, compact = false }: {
  workload: MemberWorkloadSummary;
  compact?: boolean;
}) {
  const { memberName, assignedHours, capacityHours, utilizationPercent, isOverloaded, taskCount } = workload;
  const cardClass = compact ? 'rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
    : isOverloaded ? 'rounded-lg border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/45'
    : 'rounded-lg border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60';
  const loadColor = isOverloaded ? 'bg-red-500' : compact ? 'bg-emerald-500'
    : utilizationPercent >= 85 ? 'bg-amber-500' : 'bg-blue-500';
  const textColor = compact
    ? isOverloaded ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'
    : isOverloaded ? 'text-red-700 dark:text-red-300' : 'text-slate-700 dark:text-slate-300';

  return (
    <div className={`border p-3.5 text-xs ${cardClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-semibold text-slate-900 dark:text-slate-100">{memberName}</span>
        <span className={`font-mono font-semibold tabular-nums ${textColor} ${compact ? '' : 'whitespace-nowrap'}`}>
          {compact ? `${assignedHours}/${capacityHours}h` : `${assignedHours}h / ${capacityHours}h`}
        </span>
      </div>
      <div className={`mt-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 ${compact ? 'h-1.5' : 'h-2'}`}>
        <div className={`h-full ${loadColor} ${compact ? '' : 'transition-all'}`}
          style={{ width: `${Math.min(100, utilizationPercent)}%` }} />
      </div>
      {!compact && (
        <div className="mt-1.5 flex items-center justify-between font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>{taskCount} việc</span>
          <span className={isOverloaded ? 'font-semibold text-red-700 dark:text-red-300' : undefined}>
            {isOverloaded ? `Quá tải (${utilizationPercent}%)` : `${utilizationPercent}%`}
          </span>
        </div>
      )}
    </div>
  );
}
