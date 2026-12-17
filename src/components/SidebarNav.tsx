import { useEffect, useRef } from 'react';
import {
  ClipboardCheck,
  FileSearch,
  FileUp,
  Kanban,
  LayoutGrid,
  ListChecks,
  RotateCcw,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import type { AppStep } from '../types/teampilot.ts';

interface SidebarNavProps {
  activeStep: AppStep;
  onSelectStep: (step: AppStep) => void;
  hasAnalysis: boolean;
  hasMembers: boolean;
  hasTasks: boolean;
  isDemoMode: boolean;
  onResetDemo: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const STEP_ITEMS: Array<{
  id: Exclude<AppStep, 'organizer'>;
  label: string;
  icon: typeof FileUp;
}> = [
  { id: 'import', label: 'Nhập đề bài', icon: FileUp },
  { id: 'analysis', label: 'Phân tích đề', icon: FileSearch },
  { id: 'team', label: 'Hồ sơ đội', icon: Users },
  { id: 'skillgap', label: 'Skill Gap', icon: ShieldAlert },
  { id: 'plan', label: 'Kế hoạch', icon: ListChecks },
  { id: 'kanban', label: 'Kanban tiến độ', icon: Kanban },
  { id: 'submission', label: 'Checklist nộp bài', icon: ClipboardCheck },
];

export function SidebarNav({
  activeStep,
  onSelectStep,
  hasAnalysis,
  hasMembers,
  hasTasks,
  isDemoMode,
  onResetDemo,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !mobileOpen) return;

    const desktop = window.matchMedia('(min-width: 64rem)');
    if (!desktop.matches) dialog.showModal();
    const closeOnDesktop = () => {
      if (desktop.matches) dialog.close();
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      desktop.removeEventListener('change', closeOnDesktop);
      if (dialog.open) dialog.close();
    };
  }, [mobileOpen]);

  const isStepEnabled = (step: AppStep): boolean => {
    if (step === 'import' || step === 'organizer') return true;
    if (step === 'analysis') return hasAnalysis;
    if (step === 'team') return hasAnalysis;
    if (step === 'skillgap') return hasAnalysis && hasMembers;
    if (step === 'plan') return hasAnalysis && hasMembers;
    if (step === 'kanban') return hasTasks;
    if (step === 'submission') return hasAnalysis;
    return false;
  };

  const navContent = (
    <div className="flex min-h-full flex-col justify-between gap-6 bg-white px-4 py-5 dark:bg-slate-900">
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-2 px-2">
          <div>
            <div className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Hustly TeamPilot
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng thanh điều hướng"
            className="-my-2 rounded-md p-3 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Quy trình TeamPilot" className="space-y-1">
          {STEP_ITEMS.map((item, index) => {
            const Icon = item.icon;
            const active = activeStep === item.id;
            const enabled = isStepEnabled(item.id);
            return (
              <button
                key={item.id}
                type="button"
                disabled={!enabled}
                onClick={() => {
                  onSelectStep(item.id);
                  onCloseMobile();
                }}
                aria-current={active ? 'step' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                  active
                    ? 'border-blue-200 bg-blue-50 font-semibold text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/70 dark:text-blue-300'
                    : enabled
                    ? 'border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-slate-50'
                    : 'cursor-not-allowed border-transparent text-slate-400 dark:text-slate-600'
                }`}
              >
                <span className="font-mono text-xs tabular-nums" aria-hidden="true">
                  {index + 1}
                </span>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              onSelectStep('organizer');
              onCloseMobile();
            }}
            aria-current={activeStep === 'organizer' ? 'page' : undefined}
            className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
              activeStep === 'organizer'
                ? 'border-blue-200 bg-blue-50 font-semibold text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/70 dark:text-blue-300'
                : 'border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-slate-50'
            }`}
          >
            <LayoutGrid className="h-4 w-4 shrink-0" />
            <span className="truncate">Tổng quan BTC (Mẫu)</span>
          </button>
        </div>
      </div>

      <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="px-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Dữ liệu lưu trên trình duyệt này.
        </div>
        <button
          type="button"
          onClick={() => {
            onResetDemo();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{isDemoMode ? 'Đặt lại demo' : 'Đặt lại không gian làm việc'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 overflow-y-auto border-r border-slate-200 dark:border-slate-800 lg:block">{navContent}</aside>
      <dialog
        id="mobile-navigation"
        ref={dialogRef}
        aria-label="Điều hướng TeamPilot"
        onClose={onCloseMobile}
        onClick={(event) => {
          if (event.target === event.currentTarget) onCloseMobile();
        }}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] overflow-y-auto text-slate-900 backdrop:bg-slate-950/60 dark:text-slate-100 lg:hidden"
      >
        {navContent}
      </dialog>
    </>
  );
}
