import { useState } from 'react';
import { AlertTriangle, ArrowRight, CalendarClock, Check, CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react';
import { StepFooterNav } from './StepFooterNav.tsx';
import { StepHeader } from './StepHeader.tsx';
import type { AiTrace, CompetitionAnalysis } from '../types/teampilot.ts';
import { getLinkedRubric, totalRubricWeight } from '../utils/teampilotLogic.ts';

const FIELD_CLASS =
  'w-full rounded-md border border-slate-200/90 bg-slate-50/70 px-2.5 py-1.5 text-sm text-slate-900 transition-colors hover:border-slate-300 focus:border-blue-500 focus:bg-white dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100 dark:hover:border-slate-700 dark:focus:border-blue-400 dark:focus:bg-slate-950';
const ADD_CLASS =
  'inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';
const REMOVE_CLASS =
  'shrink-0 self-start rounded p-2 text-slate-600 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400';

function SourceEvidence({ quote, page }: { quote?: string; page?: number | null }) {
  if (!quote) return null;
  return (
    <p className="source-evidence">
      Nguồn: {quote}
      {page != null && <small className="whitespace-nowrap font-medium"> tr. {page}</small>}
    </p>
  );
}

function TextFindings({
  name,
  values,
  quotes,
  pages,
  onChange,
}: {
  name: string;
  values: string[];
  quotes?: string[];
  pages?: (number | null)[];
  onChange: (values: string[], quotes: string[], pages?: (number | null)[]) => void;
}) {
  const sources = values.map((_, index) => quotes?.[index] ?? '');
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{name}</h2>
        <button
          type="button"
          className={ADD_CLASS}
          onClick={() => onChange([...values, ''], [...sources, ''], pages && [...pages, null])}
        >
          <Plus className="h-3.5 w-3.5" /> Thêm {name.toLowerCase()}
        </button>
      </div>
      {!values.length && (
        <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có {name.toLowerCase()} trong kết quả.</p>
      )}
      {values.map((value, index) => (
        <div key={index} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <textarea
              rows={2}
              aria-label={`${name} ${index + 1}`}
              className={FIELD_CLASS}
              value={value}
              onChange={(event) =>
                onChange(
                  values.map((item, i) => (i === index ? event.target.value : item)),
                  sources,
                  pages
                )
              }
            />
            <SourceEvidence quote={sources[index]} page={pages?.[index]} />
          </div>
          <button
            type="button"
            className={REMOVE_CLASS}
            aria-label={`Xóa ${name.toLowerCase()} ${index + 1}`}
            onClick={() =>
              onChange(
                values.filter((_, i) => i !== index),
                sources.filter((_, i) => i !== index),
                pages?.filter((_, i) => i !== index)
              )
            }
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
    </section>
  );
}

interface StepCompetitionAnalysisProps {
  analysis: CompetitionAnalysis;
  trace?: AiTrace;
  onChangeAnalysis: (updated: CompetitionAnalysis) => void;
  onConfirmConflict: (conflictId: string) => void;
  onBackStep?: () => void;
  onNextStep: () => void;
}

export function StepCompetitionAnalysis({
  analysis,
  trace,
  onChangeAnalysis,
  onConfirmConflict,
  onBackStep,
  onNextStep,
}: StepCompetitionAnalysisProps) {
  const hasInitialContent = Boolean(
    analysis.rubric.length ||
      analysis.deliverables.length ||
      analysis.requiredSkills.length ||
      analysis.objectives.length ||
      analysis.rules.length ||
      analysis.deadlines.length
  );
  const [isEditing, setIsEditing] = useState(!hasInitialContent);

  const totalWeight = totalRubricWeight(analysis.rubric);
  const unconfirmedConflicts = analysis.conflicts.filter((c) => !c.confirmed);

  const updateRubric = (index: number, patch: Partial<CompetitionAnalysis['rubric'][number]>) => {
    const next = analysis.rubric.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    changeRubric(next);
  };

  const changeRubric = (rubric: CompetitionAnalysis['rubric']) => {
    const requiredSkills = analysis.requiredSkills.map((skill) => {
      const previous = getLinkedRubric(skill.linkedRubricIds, skill.linkedRubricNames, analysis.rubric);
      const linked = rubric.filter((criterion) => previous.some(({ id }) => id === criterion.id));
      return {
        ...skill,
        linkedRubricIds: linked.map(({ id }) => id),
        linkedRubricNames: linked.map(({ name }) => name),
      };
    });
    onChangeAnalysis({ ...analysis, rubric, requiredSkills });
  };

  const addRubricCriterion = () => {
    const id = `rubric-${crypto.randomUUID()}`;
    onChangeAnalysis({
      ...analysis,
      rubric: [
        ...analysis.rubric,
        {
          id,
          name: 'Tiêu chí mới',
          weight: 10,
          description: 'Mô tả tiêu chí đánh giá',
        },
      ],
    });
  };

  const removeRubricCriterion = (index: number) => {
    changeRubric(analysis.rubric.filter((_, idx) => idx !== index));
  };

  const updateDeliverable = (index: number, patch: Partial<CompetitionAnalysis['deliverables'][number]>) => {
    const next = analysis.deliverables.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    onChangeAnalysis({ ...analysis, deliverables: next });
  };

  const updateRequiredSkill = (index: number, patch: Partial<CompetitionAnalysis['requiredSkills'][number]>) => {
    const next = analysis.requiredSkills.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    onChangeAnalysis({ ...analysis, requiredSkills: next });
  };

  const addRequiredSkill = () => {
    onChangeAnalysis({
      ...analysis,
      requiredSkills: [
        ...analysis.requiredSkills,
        {
          id: `req-${crypto.randomUUID()}`,
          name: 'Kỹ năng bổ sung',
          requiredLevel: 3,
          linkedRubricIds: analysis.rubric[0] ? [analysis.rubric[0].id] : [],
          linkedRubricNames: analysis.rubric[0] ? [analysis.rubric[0].name] : [],
          importance: 'Cần thiết cho tiêu chí chấm điểm đã chọn.',
        },
      ],
    });
  };

  const updateDeadline = (id: string, patch: Partial<CompetitionAnalysis['deadlines'][number]>) => {
    onChangeAnalysis({
      ...analysis,
      deadlines: analysis.deadlines.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  return (
    <div className="space-y-6">
      <StepHeader
        title="Phân tích đề và rubric"
        trace={trace}
        description={
          analysis.dataSourceLabel === 'ai'
            ? 'Kết quả AI · Có thể chỉnh sửa'
            : analysis.dataSourceLabel === 'demo'
            ? 'Kết quả mẫu · Có thể chỉnh sửa'
            : 'Kết quả chỉnh sửa thủ công'
        }
      >
        <button
          type="button"
          onClick={() => setIsEditing((prev) => !prev)}
          aria-pressed={isEditing}
          className="action-secondary"
        >
          {isEditing ? (
            <>
              <Check className="size-4 shrink-0" aria-hidden="true" />
              <span>Xong chỉnh sửa</span>
            </>
          ) : (
            <>
              <Pencil className="size-4 shrink-0" aria-hidden="true" />
              <span>Chỉnh sửa thông tin</span>
            </>
          )}
        </button>
        <button type="button" onClick={onNextStep} className="action-primary">
          Tiếp tục đến hồ sơ đội <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </StepHeader>

      {analysis.conflicts.length > 0 && (
        <section
          aria-label="Cảnh báo xung đột tài liệu"
          className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-800/80 dark:bg-amber-950/35"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Phát hiện {analysis.conflicts.length} điểm mâu thuẫn / cần xác nhận
                {unconfirmedConflicts.length > 0
                  ? ` (${unconfirmedConflicts.length} chưa xác nhận)`
                  : ' (Đã xác nhận hết)'}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {analysis.conflicts.map((cf) => (
              <div
                key={cf.id}
                className="space-y-2.5 rounded-lg border border-amber-200 bg-white p-4 dark:border-amber-800/60 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">{cf.field}</span>
                      {!cf.confirmed && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                          Cần xác nhận
                        </span>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{cf.description}</p>
                  </div>
                  {cf.confirmed ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 whitespace-nowrap dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Đã xác nhận</span>
                    </span>
                  ) : (
                    <button type="button" onClick={() => onConfirmConflict(cf.id)} className="action-primary">
                      Xác nhận hướng xử lý
                    </button>
                  )}
                </div>
                <div className="grid gap-2 text-sm text-slate-600 dark:text-slate-300 sm:grid-cols-2">
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/70">
                    <span className="font-medium text-slate-900 dark:text-slate-100">Nguồn A: </span>
                    {cf.sourceA}
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/70">
                    <span className="font-medium text-slate-900 dark:text-slate-100">Nguồn B: </span>
                    {cf.sourceB}
                  </div>
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-200">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">Đề xuất: </span>
                  {cf.suggestedResolution}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {!isEditing ? (
        <>
          {/* Quick Scannable KPI Strip + Summary View */}
          <section
            aria-label="Chỉ số tóm tắt cuộc thi"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            <div className="surface-card p-3.5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Tổng trọng số Rubric</div>
              <div className={`mt-1 font-mono text-xl font-bold tabular-nums ${totalWeight === 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {totalWeight}%
              </div>
            </div>
            <div className="surface-card p-3.5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Sản phẩm cần nộp</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {analysis.deliverables.length} mục
              </div>
            </div>
            <div className="surface-card p-3.5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Kỹ năng yêu cầu</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {analysis.requiredSkills.length} kỹ năng
              </div>
            </div>
            <div className="surface-card p-3.5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Xung đột tài liệu</div>
              <div className={`mt-1 font-mono text-xl font-bold tabular-nums ${unconfirmedConflicts.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {unconfirmedConflicts.length > 0 ? `${unconfirmedConflicts.length} cần xác nhận` : 'Đã rõ'}
              </div>
            </div>
          </section>

          <section
            aria-label="Thông tin chung cuộc thi"
            className="surface-card grid gap-4 p-4 sm:grid-cols-3 sm:p-5"
          >
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Tên cuộc thi</div>
              <div className="mt-1 text-base font-bold text-slate-900 dark:text-slate-50">
                {analysis.competitionName || 'Chưa đặt tên cuộc thi'}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Bảng / Hướng thi</div>
              <div className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">
                {analysis.track || 'Chưa ghi nhận bảng thi'}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Khung thời gian lập kế hoạch</div>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                {analysis.planningDays} ngày thực hiện
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Rubric chấm điểm & trọng số
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tổng trọng số hiện tại:{' '}
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      totalWeight === 100
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {totalWeight}%
                  </span>
                  {totalWeight !== 100 && ' (khuyến nghị điều chỉnh về 100%)'}
                </p>
              </div>
              <button type="button" onClick={() => setIsEditing(true)} className={ADD_CLASS}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sửa rubric</span>
              </button>
            </div>

            {!analysis.rubric.length ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Chưa có tiêu chí chấm điểm. Bấm &ldquo;Chỉnh sửa thông tin&rdquo; để bổ sung tiêu chí từ đề bài.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {analysis.rubric.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{item.name}</h3>
                        <span className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-blue-700 dark:border-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
                          {item.weight}%
                        </span>
                      </div>
                      <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-blue-600 dark:bg-blue-500"
                          style={{ width: `${Math.max(4, Math.min(100, item.weight))}%` }}
                        />
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{item.description}</p>
                    </div>
                    <SourceEvidence quote={item.sourceQuote} page={item.sourcePage} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Sản phẩm cần nộp</h2>
              {!analysis.deliverables.length && (
                <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có sản phẩm cần nộp trong kết quả.</p>
              )}
              <div className="space-y-3">
                {analysis.deliverables.map((d) => (
                  <div
                    key={d.id}
                    className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{d.title}</h3>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                          d.optional
                            ? 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {d.optional ? 'Tùy chọn' : 'Bắt buộc'}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{d.requirement}</p>
                    <SourceEvidence quote={d.sourceQuote} page={d.sourcePage} />
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Kỹ năng cần có (gắn với Rubric)
              </h2>
              {!analysis.requiredSkills.length && (
                <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có kỹ năng cần có trong kết quả.</p>
              )}
              <div className="space-y-3">
                {analysis.requiredSkills.map((sk) => {
                  const linked = getLinkedRubric(sk.linkedRubricIds, sk.linkedRubricNames, analysis.rubric);
                  return (
                    <div
                      key={sk.id}
                      className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{sk.name}</h3>
                        <span className="rounded-md border border-slate-300 bg-white px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                          Mức {sk.requiredLevel}/5
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{sk.importance}</p>
                      {linked.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {linked.map((criterion) => (
                            <span
                              key={criterion.id}
                              className="rounded border border-blue-200 bg-blue-50/80 px-2 py-0.5 text-xs font-medium text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200"
                            >
                              {criterion.name} ({criterion.weight}%)
                            </span>
                          ))}
                        </div>
                      )}
                      <SourceEvidence quote={sk.sourceQuote} page={sk.sourcePage} />
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <section className="grid gap-6 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5 lg:grid-cols-2">
            <div className="space-y-5">
              <div className="space-y-2.5">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Mục tiêu</h2>
                {!analysis.objectives.length ? (
                  <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có mục tiêu trong kết quả.</p>
                ) : (
                  <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                    {analysis.objectives.map((obj, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <p className="leading-relaxed">{obj}</p>
                        <SourceEvidence
                          quote={analysis.objectiveSourceQuotes?.[idx]}
                          page={analysis.objectiveSourcePages?.[idx]}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2.5">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Quy định</h2>
                {!analysis.rules.length ? (
                  <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có quy định trong kết quả.</p>
                ) : (
                  <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                    {analysis.rules.map((rule, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <p className="leading-relaxed">{rule}</p>
                        <SourceEvidence
                          quote={analysis.ruleSourceQuotes?.[idx]}
                          page={analysis.ruleSourcePages?.[idx]}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Các mốc thời hạn</h2>
              {!analysis.deadlines.length && (
                <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có mốc thời hạn trong kết quả.</p>
              )}
              <div className="space-y-2.5">
                {analysis.deadlines.map((dl) => (
                  <div
                    key={dl.id}
                    className={`space-y-1.5 rounded-lg border p-3.5 text-xs ${
                      dl.isConflict
                        ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200'
                        : 'border-slate-200 bg-slate-50/80 text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{dl.label}</span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-current/20 bg-white/70 px-2 py-0.5 font-mono font-semibold tabular-nums dark:bg-slate-900/80">
                        <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
                        {dl.datetime || 'Chưa rõ'}
                      </span>
                    </div>
                    {dl.source && (
                      <div className="text-slate-600 dark:text-slate-300">Nguồn mốc: {dl.source}</div>
                    )}
                    <SourceEvidence quote={dl.sourceQuote} page={dl.sourcePage} />
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      ) : (
        <>
          {/* Full Quiet-Editable Form Mode */}
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Rubric chấm điểm & trọng số
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tổng trọng số hiện tại:{' '}
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      totalWeight === 100
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {totalWeight}%
                  </span>
                  {totalWeight !== 100 && ' (khuyến nghị điều chỉnh về 100%)'}
                </p>
              </div>
              <button
                type="button"
                onClick={addRubricCriterion}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Thêm tiêu chí</span>
              </button>
            </div>

            {!analysis.rubric.length && (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Chưa có tiêu chí chấm điểm. Bạn có thể thêm tiêu chí từ đề bài.
              </p>
            )}
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {analysis.rubric.map((item, idx) => (
                <li
                  key={item.id}
                  className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-start gap-x-2 gap-y-2 py-3 md:grid-cols-[minmax(0,2fr)_6rem_minmax(0,3fr)_auto] md:gap-x-4"
                >
                  <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <span>Tiêu chí</span>
                    <input
                      type="text"
                      aria-label={`Tên tiêu chí ${idx + 1}`}
                      className={FIELD_CLASS}
                      value={item.name}
                      onChange={(e) => updateRubric(idx, { name: e.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <span>Trọng số (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      aria-label={`Trọng số ${item.name}`}
                      className={`${FIELD_CLASS} font-mono tabular-nums`}
                      value={item.weight}
                      onChange={(e) =>
                        updateRubric(idx, { weight: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })
                      }
                    />
                  </label>
                  <div className="col-span-3 row-start-2 min-w-0 md:col-span-1 md:row-start-auto">
                    <label className="block space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <span>Mô tả</span>
                      <textarea
                        rows={2}
                        aria-label={`Mô tả ${item.name}`}
                        className={FIELD_CLASS}
                        value={item.description}
                        onChange={(e) => updateRubric(idx, { description: e.target.value })}
                      />
                    </label>
                    <SourceEvidence quote={item.sourceQuote} page={item.sourcePage} />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRubricCriterion(idx)}
                    aria-label={`Xóa tiêu chí ${item.name}`}
                    className={`row-start-1 mt-4 ${REMOVE_CLASS} md:row-start-auto`}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5 md:grid-cols-12">
            <div className="md:col-span-4">
              <label htmlFor="comp-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tên cuộc thi
              </label>
              <input
                id="comp-name"
                type="text"
                value={analysis.competitionName}
                onChange={(e) => onChangeAnalysis({ ...analysis, competitionName: e.target.value })}
                className={`mt-1 ${FIELD_CLASS} py-2 font-medium`}
              />
            </div>
            <div className="md:col-span-5">
              <label htmlFor="comp-track" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Bảng / Hướng thi
              </label>
              <input
                id="comp-track"
                type="text"
                value={analysis.track}
                onChange={(e) => onChangeAnalysis({ ...analysis, track: e.target.value })}
                className={`mt-1 ${FIELD_CLASS} py-2`}
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="comp-days" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Số ngày thực hiện (tính tải giờ)
              </label>
              <input
                id="comp-days"
                type="number"
                min={1}
                max={30}
                value={analysis.planningDays}
                onChange={(e) =>
                  onChangeAnalysis({
                    ...analysis,
                    planningDays: Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                  })
                }
                className={`mt-1 ${FIELD_CLASS} py-2 font-mono tabular-nums`}
              />
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Sản phẩm cần nộp</h2>
                <button
                  type="button"
                  className={ADD_CLASS}
                  onClick={() =>
                    onChangeAnalysis({
                      ...analysis,
                      deliverables: [
                        ...analysis.deliverables,
                        { id: crypto.randomUUID(), title: 'Sản phẩm mới', requirement: '' },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm sản phẩm
                </button>
              </div>
              {!analysis.deliverables.length && (
                <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có sản phẩm cần nộp trong kết quả.</p>
              )}
              <div className="space-y-3">
                {analysis.deliverables.map((d, idx) => (
                  <div
                    key={d.id}
                    className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        aria-label={`Tiêu đề sản phẩm ${idx + 1}`}
                        value={d.title}
                        onChange={(e) => updateDeliverable(idx, { title: e.target.value })}
                        className={`${FIELD_CLASS} min-w-0 font-semibold`}
                      />
                      <label className="flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={Boolean(d.optional)}
                          onChange={(e) => updateDeliverable(idx, { optional: e.target.checked })}
                          className="rounded border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900"
                        />
                        <span>Tùy chọn</span>
                      </label>
                      <button
                        type="button"
                        className={REMOVE_CLASS}
                        aria-label={`Xóa sản phẩm ${d.title}`}
                        onClick={() =>
                          onChangeAnalysis({
                            ...analysis,
                            deliverables: analysis.deliverables.filter(({ id }) => id !== d.id),
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      aria-label={`Yêu cầu ${d.title}`}
                      value={d.requirement}
                      onChange={(e) => updateDeliverable(idx, { requirement: e.target.value })}
                      className={FIELD_CLASS}
                    />
                    <SourceEvidence quote={d.sourceQuote} page={d.sourcePage} />
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Kỹ năng cần có (gắn với Rubric)
                </h2>
                <button
                  type="button"
                  onClick={addRequiredSkill}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Thêm kỹ năng</span>
                </button>
              </div>
              {!analysis.requiredSkills.length && (
                <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có kỹ năng cần có trong kết quả.</p>
              )}
              <div className="space-y-3">
                {analysis.requiredSkills.map((sk, idx) => {
                  const linked = getLinkedRubric(sk.linkedRubricIds, sk.linkedRubricNames, analysis.rubric);
                  return (
                    <div
                      key={sk.id}
                      className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          aria-label={`Tên kỹ năng ${idx + 1}`}
                          value={sk.name}
                          onChange={(e) => updateRequiredSkill(idx, { name: e.target.value })}
                          className={`${FIELD_CLASS} min-w-0 font-semibold`}
                        />
                        <select
                          aria-label={`Mức yêu cầu ${sk.name}`}
                          value={sk.requiredLevel}
                          onChange={(e) =>
                            updateRequiredSkill(idx, {
                              requiredLevel: Number(e.target.value) || 3,
                            })
                          }
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {[1, 2, 3, 4, 5].map((lv) => (
                            <option key={lv} value={lv}>
                              Mức {lv}/5
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className={REMOVE_CLASS}
                          aria-label={`Xóa kỹ năng ${sk.name}`}
                          onClick={() =>
                            onChangeAnalysis({
                              ...analysis,
                              requiredSkills: analysis.requiredSkills.filter(({ id }) => id !== sk.id),
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        className={FIELD_CLASS}
                        aria-label={`Tầm quan trọng của ${sk.name}`}
                        value={sk.importance}
                        onChange={(event) => updateRequiredSkill(idx, { importance: event.target.value })}
                      />
                      {analysis.rubric.length > 0 && (
                        <fieldset className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
                          <legend className="mb-1">Rubric liên quan đến {sk.name}</legend>
                          {analysis.rubric.map((criterion) => (
                            <label key={criterion.id} className="flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={linked.includes(criterion)}
                                onChange={(event) => {
                                  const updated = event.target.checked
                                    ? [...linked, criterion]
                                    : linked.filter(({ id }) => id !== criterion.id);
                                  updateRequiredSkill(idx, {
                                    linkedRubricIds: updated.map(({ id }) => id),
                                    linkedRubricNames: updated.map(({ name }) => name),
                                  });
                                }}
                              />
                              {criterion.name}
                            </label>
                          ))}
                        </fieldset>
                      )}
                      <SourceEvidence quote={sk.sourceQuote} page={sk.sourcePage} />
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <section className="grid gap-6 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5 lg:grid-cols-2">
            <div className="space-y-5">
              <TextFindings
                name="Mục tiêu"
                values={analysis.objectives}
                quotes={analysis.objectiveSourceQuotes}
                pages={analysis.objectiveSourcePages}
                onChange={(objectives, objectiveSourceQuotes, objectiveSourcePages) =>
                  onChangeAnalysis({ ...analysis, objectives, objectiveSourceQuotes, objectiveSourcePages })
                }
              />
              <TextFindings
                name="Quy định"
                values={analysis.rules}
                quotes={analysis.ruleSourceQuotes}
                pages={analysis.ruleSourcePages}
                onChange={(rules, ruleSourceQuotes, ruleSourcePages) =>
                  onChangeAnalysis({ ...analysis, rules, ruleSourceQuotes, ruleSourcePages })
                }
              />
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Các mốc thời hạn</h2>
                <button
                  type="button"
                  className={ADD_CLASS}
                  onClick={() =>
                    onChangeAnalysis({
                      ...analysis,
                      deadlines: [
                        ...analysis.deadlines,
                        { id: crypto.randomUUID(), label: 'Mốc mới', datetime: '', source: '' },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm thời hạn
                </button>
              </div>
              {!analysis.deadlines.length && (
                <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có mốc thời hạn trong kết quả.</p>
              )}
              <div className="space-y-2">
                {analysis.deadlines.map((dl) => (
                  <div
                    key={dl.id}
                    className={`space-y-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                      dl.isConflict
                        ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200'
                        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <input
                        type="text"
                        className={FIELD_CLASS}
                        aria-label={`Tên thời hạn ${dl.label}`}
                        value={dl.label}
                        onChange={(event) => updateDeadline(dl.id, { label: event.target.value })}
                      />
                      <button
                        type="button"
                        className={REMOVE_CLASS}
                        aria-label={`Xóa thời hạn ${dl.label}`}
                        onClick={() =>
                          onChangeAnalysis({
                            ...analysis,
                            deadlines: analysis.deadlines.filter(({ id }) => id !== dl.id),
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        className={FIELD_CLASS}
                        aria-label={`Thời điểm ${dl.label}`}
                        placeholder="DD/MM/YYYY HH:mm"
                        value={dl.datetime}
                        onChange={(event) => updateDeadline(dl.id, { datetime: event.target.value })}
                      />
                      <input
                        type="text"
                        className={FIELD_CLASS}
                        aria-label={`Nguồn thời hạn ${dl.label}`}
                        placeholder="Nguồn thời hạn"
                        value={dl.source}
                        onChange={(event) => updateDeadline(dl.id, { source: event.target.value })}
                      />
                    </div>
                    <SourceEvidence quote={dl.sourceQuote} page={dl.sourcePage} />
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      <StepFooterNav
        backLabel="Quay lại nhập đề"
        onBack={onBackStep}
        nextLabel="Tiếp tục đến hồ sơ đội"
        onNext={onNextStep}
      />
    </div>
  );
}
