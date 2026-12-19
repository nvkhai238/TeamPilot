interface ProgressBarProps {
  value: number;
  max: number;
  ariaLabel: string;
  ariaValueText?: string;
  className?: string;
}

export function ProgressBar({
  value,
  max,
  ariaLabel,
  ariaValueText,
  className = 'h-2 w-full',
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.max(0, Math.min(safeMax, value));
  const percent = Math.round((clamped / safeMax) * 100);

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuetext={ariaValueText}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      className={`overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 ${className}`}
    >
      <div
        className="h-full rounded-full bg-blue-600 transition-all dark:bg-blue-500"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
