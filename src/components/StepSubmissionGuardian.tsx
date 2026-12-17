import { AlertCircle, AlertTriangle, CheckCircle2, Clock, Download, ShieldCheck } from 'lucide-react';
import type {
  ChecklistStatus,
  CompetitionAnalysis,
  SubmissionItem,
  TeamMember,
} from '../types/teampilot.ts';
import { CHECKLIST_STATUS_LABELS, evaluateSubmissionReadiness, suggestInternalDeadline } from '../utils/teampilotLogic.ts';

interface StepSubmissionGuardianProps {
  analysis: CompetitionAnalysis;
  members: TeamMember[];
  checklist: SubmissionItem[];
  internalDeadline: string;
  onDownloadMarkdown: () => void;
  onChangeChecklist: (items: SubmissionItem[]) => void;
  onChangeInternalDeadline: (value: string) => void;
  onConfirmConflict: (conflictId: string) => void;
}

const STATUS_OPTIONS: Array<{
  value: ChecklistStatus;
  activeClass: string;
}> = [
  {
    value: 'Missing',
    activeClass: 'border-red-300 bg-red-50 font-semibold text-red-800 dark:border-red-700 dark:bg-red-950/70 dark:text-red-200',
  },
  {
    value: 'Not verified',
    activeClass: 'border-amber-300 bg-amber-50 font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200',
  },
  {
    value: 'User-confirmed',
    activeClass: 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200',
  },
];

export function StepSubmissionGuardian({
  analysis,
  members,
  checklist,
  internalDeadline,
  onDownloadMarkdown,
  onChangeChecklist,
  onChangeInternalDeadline,
  onConfirmConflict,
}: StepSubmissionGuardianProps) {
  const readiness = evaluateSubmissionReadiness(checklist, analysis.conflicts);
  const flaggedDeadlines = analysis.deadlines.filter(({ isConflict }) => isConflict);

  const updateItem = (id: string, patch: Partial<SubmissionItem>) => {
    onChangeChecklist(
      checklist.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              <span className="font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
                {readiness.confirmedCount}/{readiness.total}
              </span>{' '}
              hạng mục đã xác nhận
            </span>
            <span aria-hidden="true">·</span>
            <span>Xác nhận thủ công bởi thành viên đội</span>
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Submission Guardian — Canh nộp bài đủ & đúng hạn
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold whitespace-nowrap ${
              readiness.isReadyToSubmit
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200'
                : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200'
            }`}
          >
            {readiness.isReadyToSubmit ? (
              <>
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Đã xác nhận các mục bắt buộc</span>
              </>
            ) : checklist.length === 0 && readiness.unconfirmedConflicts === 0 ? (
              <span>Chưa có hạng mục để rà soát</span>
            ) : (
              <>
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>
                  Còn {readiness.requiredIncomplete} mục bắt buộc &{' '}
                  {readiness.unconfirmedConflicts} xung đột
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onDownloadMarkdown}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Tải kế hoạch và checklist (.md)
          </button>
        </div>
      </div>

      {/* Honest limitation banner */}
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
        <strong className="text-slate-900 dark:text-slate-100">Nguyên tắc trung thực của Submission Guardian:</strong> Hệ thống chỉ sinh checklist từ yêu cầu đề bài và theo dõi trạng thái xác nhận của thành viên. TeamPilot không tự mở đường dẫn ngoài để kiểm tra truy cập và không tự chấm điểm chất lượng bài nộp.
      </div>

      {/* Deadline conflicts & Internal safe deadline */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Kiểm soát hạn nộp & Mốc nội bộ an toàn
            </h2>
          </div>
          <div className="flex flex-col gap-1.5 text-xs sm:flex-row sm:items-center sm:gap-2">
            <label
              htmlFor="internal-deadline-input"
              className="font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap"
            >
              Hạn nội bộ của đội
            </label>
            <input
              id="internal-deadline-input"
              type="text"
              value={internalDeadline}
              onChange={(e) => onChangeInternalDeadline(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:w-80"
            />
          </div>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          <strong>Đề xuất của TeamPilot:</strong> {suggestInternalDeadline(analysis)}
        </p>
        {flaggedDeadlines.length > 0 && (
          <div className="space-y-1 text-xs text-amber-800 dark:text-amber-200">
            <h3 className="font-semibold">Mốc hạn nộp có mâu thuẫn</h3>
            <ul className="list-disc space-y-1 pl-5">
              {flaggedDeadlines.map((deadline) => (
                <li key={deadline.id}>{deadline.label}: {deadline.datetime || 'Chưa rõ thời điểm'}</li>
              ))}
            </ul>
          </div>
        )}

        {analysis.conflicts.map((cf) => (
          <div
            key={cf.id}
            className={`space-y-2.5 rounded-lg border p-4 ${
              cf.confirmed
                ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-800/80 dark:bg-emerald-950/35'
                : 'border-amber-300 bg-amber-50 dark:border-amber-800/80 dark:bg-amber-950/40'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">{cf.field}</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{cf.description}</p>
              </div>
              {cf.confirmed ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-200 whitespace-nowrap">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Đã xác nhận hướng xử lý</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onConfirmConflict(cf.id)}
                  className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 dark:hover:bg-amber-500 whitespace-nowrap"
                >
                  Xác nhận hướng xử lý
                </button>
              )}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {cf.sourceA} <span aria-hidden="true">·</span> {cf.sourceB}
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-200">
              {cf.chosenResolution || cf.suggestedResolution}
            </p>
          </div>
        ))}
      </section>

      {/* Checklist items */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
          Danh sách kiểm tra sản phẩm nộp bài
        </h2>

        <div className="space-y-4">
          {checklist.map((item) => (
            <div
              key={item.id}
              className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-2xl space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {item.deliverableTitle}
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {item.optional ? '· Tùy chọn' : '· Bắt buộc'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{item.requirement}</p>
                  {item.warningNote && (
                    <div className="flex items-start gap-1.5 pt-1 text-xs text-amber-700 dark:text-amber-300">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{item.warningNote}</span>
                    </div>
                  )}
                </div>

                {/* Status selector buttons */}
                <div
                  className="flex flex-wrap items-center gap-1.5 shrink-0"
                  role="group"
                  aria-label={`Trạng thái ${item.deliverableTitle}`}
                >
                  {STATUS_OPTIONS.map((opt) => {
                    const isActive = item.status === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => updateItem(item.id, { status: opt.value })}
                        className={`rounded-lg border px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                          isActive
                            ? opt.activeClass
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        {CHECKLIST_STATUS_LABELS[opt.value]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 border-t border-slate-200 pt-3 dark:border-slate-800 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label
                    htmlFor={`owner-${item.id}`}
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Người chịu trách nhiệm rà soát
                  </label>
                  <select
                    id={`owner-${item.id}`}
                    value={item.ownerMemberId}
                    onChange={(e) =>
                      updateItem(item.id, { ownerMemberId: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Chưa gán</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-8">
                  <label
                    htmlFor={`evidence-${item.id}`}
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Đường dẫn hoặc ghi chú kiểm tra thủ công (ví dụ: đã mở thử tab ẩn danh)
                  </label>
                  <input
                    id={`evidence-${item.id}`}
                    type="text"
                    value={item.evidenceUrlOrNote}
                    onChange={(e) =>
                      updateItem(item.id, { evidenceUrlOrNote: e.target.value })
                    }
                    placeholder="Dán URL đã kiểm tra hoặc ghi chú xác nhận..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
