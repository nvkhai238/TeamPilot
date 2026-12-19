import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

interface StepFooterNavProps {
  backLabel?: string;
  onBack?: () => void;
  nextLabel?: string;
  onNext?: () => void;
  nextDisabled?: boolean;
  nextIcon?: ReactNode;
}

export function StepFooterNav({
  backLabel,
  onBack,
  nextLabel,
  onNext,
  nextDisabled = false,
  nextIcon,
}: StepFooterNavProps) {
  if (!onBack && !onNext) return null;

  return (
    <footer
      aria-label="Điều hướng bước"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800"
    >
      <div>
        {onBack && backLabel && (
          <button type="button" onClick={onBack} className="action-secondary">
            <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
            <span>{backLabel}</span>
          </button>
        )}
      </div>
      <div>
        {onNext && nextLabel && (
          <button
            type="button"
            onClick={onNext}
            disabled={nextDisabled}
            className="action-primary"
          >
            <span>{nextLabel}</span>
            {nextIcon ?? <ArrowRight className="size-4 shrink-0" aria-hidden="true" />}
          </button>
        )}
      </div>
    </footer>
  );
}
