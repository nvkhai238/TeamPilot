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
  hasSkillGaps: boolean;
  hasTasks: boolean;
  isDemoMode: boolean;
  onResetDemo: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const STEP_ITEMS: Array<{
  id: AppStep;
  num: string;
  label: string;
  icon: typeof FileUp;
}> = [
  { id: 'import', num: '01', label: 'Nhập đề bài', icon: FileUp },
  { id: 'analysis', num: '02', label: 'Phân tích đề & Rubric', icon: FileSearch },
  { id: 'team', num: '03', label: 'Hồ sơ đội', icon: Users },
  { id: 'skillgap', num: '04', label: 'Skill Gap', icon: ShieldAlert },
  { id: 'plan', num: '05', label: 'Kế hoạch & Phân công', icon: ListChecks },
  { id: 'kanban', num: '06', label: 'Kanban tiến độ', icon: Kanban },
  { id: 'submission', num: '07', label: 'Checklist nộp bài', icon: ClipboardCheck },
];

export function SidebarNav({
  activeStep,
  onSelectStep,
  hasAnalysis,
  hasMembers,
  hasSkillGaps,
  hasTasks,
  isDemoMode,
  onResetDemo,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const isStepEnabled = (step: AppStep): boolean => {
    if (step === 'import' || step === 'organizer') return true;
    if (step === 'analysis') return hasAnalysis;
    if (step === 'team') return hasAnalysis || hasMembers;
    if (step === 'skillgap') return hasAnalysis && hasMembers;
    if (step === 'plan') return hasAnalysis && hasMembers && hasSkillGaps;
    if (step === 'kanban') return hasTasks;
    if (step === 'submission') return hasAnalysis;
    return false;
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between border-r border-slate-200 bg-white px-4 py-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-2 px-2">
          <div>
            <div className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Hustly TeamPilot
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              From forming teams to finishing competitions.
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng thanh điều hướng"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Quy trình TeamPilot" className="space-y-1">
          <div className="px-2 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Luồng xử lý sau khi lập đội
          </div>
          {STEP_ITEMS.map((item) => {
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
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active
                      ? 'font-semibold text-blue-600 dark:text-blue-400'
                      : enabled
                      ? 'text-slate-400 dark:text-slate-500'
                      : 'text-slate-300 dark:text-slate-600'
                  }`}
                >
                  {item.num}
                </span>
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="px-2 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Góc nhìn mở rộng
          </div>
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
          {isDemoMode
            ? 'Đang chạy bộ dữ liệu giả lập HACK@HUSTLY 2026.'
            : 'Dữ liệu được lưu tự động trên trình duyệt.'}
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
          <span>Reset demo</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[260px] shrink-0 lg:block">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/50 dark:bg-slate-950/75"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[272px] max-w-[85vw]">{navContent}</div>
        </div>
      )}
    </>
  );
}
