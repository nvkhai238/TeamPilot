import type { ReactNode } from 'react';
import type { AiTrace } from '../types/teampilot.ts';
import { AiTracePanel } from './AiTracePanel.tsx';

export function StepHeader({ title, description, children, trace }: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  trace?: AiTrace;
}) {
  return (
    <>
      <header className="flex flex-col gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 sm:gap-4 sm:pb-5 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">
            {title}
          </h1>
          {description && <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{description}</p>}
        </div>
        {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
      </header>
      {trace && <AiTracePanel trace={trace} />}
    </>
  );
}
