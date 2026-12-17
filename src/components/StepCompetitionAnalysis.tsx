import { AlertTriangle, ArrowRight, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import type { CompetitionAnalysis } from '../types/teampilot.ts';
import { getLinkedRubric } from '../utils/teampilotLogic.ts';

const FIELD_CLASS = 'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
const ADD_CLASS = 'inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';
const REMOVE_CLASS = 'shrink-0 self-start rounded p-1 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400';

function TextFindings({ name, values, quotes, onChange }: {
  name: string;
  values: string[];
  quotes?: string[];
  onChange: (values: string[], quotes: string[]) => void;
}) {
  const sources = values.map((_, index) => quotes?.[index] ?? '');
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{name}</h2>
        <button type="button" className={ADD_CLASS} onClick={() => onChange([...values, ''], [...sources, ''])}>
          <Plus className="h-3.5 w-3.5" /> Thêm {name.toLowerCase()}
        </button>
      </div>
      {values.map((value, index) => (
        <div key={index} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <textarea
              rows={2}
              aria-label={`${name} ${index + 1}`}
              className={FIELD_CLASS}
              value={value}
              onChange={(event) => onChange(values.map((item, i) => i === index ? event.target.value : item), sources)}
            />
            {sources[index] && <p className="text-xs text-slate-500 dark:text-slate-400">Nguồn: {sources[index]}</p>}
          </div>
          <button
            type="button"
            className={REMOVE_CLASS}
            aria-label={`Xóa ${name.toLowerCase()} ${index + 1}`}
            onClick={() => onChange(values.filter((_, i) => i !== index), sources.filter((_, i) => i !== index))}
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
  onChangeAnalysis: (updated: CompetitionAnalysis) => void;
  onConfirmConflict: (conflictId: string) => void;
  onNextStep: () => void;
}

export function StepCompetitionAnalysis({
  analysis,
  onChangeAnalysis,
  onConfirmConflict,
  onNextStep,
}: StepCompetitionAnalysisProps) {
  const totalWeight = analysis.rubric.reduce((sum, r) => sum + (Number(r.weight) || 0), 0);
  const unconfirmedConflicts = analysis.conflicts.filter((c) => !c.confirmed);

  const updateRubric = (
    index: number,
    patch: Partial<CompetitionAnalysis['rubric'][number]>
  ) => {
    const next = analysis.rubric.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    changeRubric(next);
  };

  const changeRubric = (rubric: CompetitionAnalysis['rubric']) => {
    const requiredSkills = analysis.requiredSkills.map((skill) => {
      const previous = getLinkedRubric(skill.linkedRubricIds, skill.linkedRubricNames, analysis.rubric);
      const linked = rubric.filter((criterion) => previous.some(({ id }) => id === criterion.id));
      return { ...skill, linkedRubricIds: linked.map(({ id }) => id), linkedRubricNames: linked.map(({ name }) => name) };
    });
    onChangeAnalysis({ ...analysis, rubric, requiredSkills });
  };

  const addRubricCriterion = () => {
    const id = `rubric-${Date.now()}`;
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

  const updateDeliverable = (
    index: number,
    patch: Partial<CompetitionAnalysis['deliverables'][number]>
  ) => {
    const next = analysis.deliverables.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    onChangeAnalysis({ ...analysis, deliverables: next });
  };

  const updateRequiredSkill = (
    index: number,
    patch: Partial<CompetitionAnalysis['requiredSkills'][number]>
  ) => {
    const next = analysis.requiredSkills.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    onChangeAnalysis({ ...analysis, requiredSkills: next });
  };

  const addRequiredSkill = () => {
    onChangeAnalysis({
      ...analysis,
      requiredSkills: [
        ...analysis.requiredSkills,
        {
          id: `req-${Date.now()}`,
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
      deadlines: analysis.deadlines.map((item) => item.id === id ? { ...item, ...patch } : item),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Nguồn dữ liệu:{' '}
              {analysis.dataSourceLabel === 'ai'
                ? 'AI trích xuất trực tiếp'
                : analysis.dataSourceLabel === 'demo'
                ? 'Dữ liệu giả lập HACK@HUSTLY'
                : 'Chỉnh sửa thủ công'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Đối chiếu và chỉnh sửa kết quả trích xuất</span>
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Phân tích đề bài & Rubric chấm điểm
          </h1>
        </div>
        <button
          type="button"
          onClick={onNextStep}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
        >
          <span>Tiếp tục: Hồ sơ đội</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {analysis.conflicts.length > 0 && (
        <section
          aria-label="Cảnh báo xung đột tài liệu"
          className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-800/80 dark:bg-amber-950/35"
        >
          <div className="flex items-center justify-between gap-2">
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
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">{cf.field}</div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{cf.description}</p>
                  </div>
                  {cf.confirmed ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 whitespace-nowrap">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Đã xác nhận</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onConfirmConflict(cf.id)}
                      className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700 dark:hover:bg-amber-500 whitespace-nowrap"
                    >
                      Xác nhận hướng xử lý an toàn
                    </button>
                  )}
                </div>
                <div className="grid gap-2 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-2">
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

      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-12">
        <div className="md:col-span-4">
          <label htmlFor="comp-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Tên cuộc thi
          </label>
          <input
            id="comp-name"
            type="text"
            value={analysis.competitionName}
            onChange={(e) =>
              onChangeAnalysis({ ...analysis, competitionName: e.target.value })
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Thêm tiêu chí</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-3">Tiêu chí</th>
                <th className="w-24 py-2 pr-3 text-right">Trọng số</th>
                <th className="py-2 pr-3">Mô tả & trích dẫn nguồn</th>
                <th className="w-12 py-2 text-right">Xóa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {analysis.rubric.map((item, idx) => (
                <tr key={item.id} className="align-top">
                  <td className="py-3 pr-3">
                    <input
                      type="text"
                      aria-label={`Tên tiêu chí ${idx + 1}`}
                      value={item.name}
                      onChange={(e) => updateRubric(idx, { name: e.target.value })}
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </td>
                  <td className="py-3 pr-3">
                    <input
                      type="number"
                      aria-label={`Trọng số ${item.name}`}
                      min={0}
                      max={100}
                      value={item.weight}
                      onChange={(e) =>
                        updateRubric(idx, { weight: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </td>
                  <td className="space-y-1.5 py-3 pr-3">
                    <input
                      type="text"
                      aria-label={`Mô tả ${item.name}`}
                      value={item.description}
                      onChange={(e) => updateRubric(idx, { description: e.target.value })}
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    />
                    {item.sourceQuote && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Bằng chứng nguồn: <span className="italic">{item.sourceQuote}</span>
                      </div>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => removeRubricCriterion(idx)}
                      aria-label={`Xóa tiêu chí ${item.name}`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Sản phẩm cần nộp</h2>
            <button type="button" className={ADD_CLASS} onClick={() => onChangeAnalysis({
              ...analysis, deliverables: [...analysis.deliverables, { id: crypto.randomUUID(), title: 'Sản phẩm mới', requirement: '' }],
            })}>
              <Plus className="h-3.5 w-3.5" /> Thêm sản phẩm
            </button>
          </div>
          <div className="space-y-3">
            {analysis.deliverables.map((d, idx) => (
              <div
                key={d.id}
                className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    aria-label={`Tiêu đề sản phẩm ${idx + 1}`}
                    value={d.title}
                    onChange={(e) => updateDeliverable(idx, { title: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <label className="flex shrink-0 items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={Boolean(d.optional)}
                      onChange={(e) =>
                        updateDeliverable(idx, { optional: e.target.checked })
                      }
                      className="rounded border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900"
                    />
                    <span>Tùy chọn</span>
                  </label>
                  <button type="button" className={REMOVE_CLASS} aria-label={`Xóa sản phẩm ${d.title}`}
                    onClick={() => onChangeAnalysis({ ...analysis, deliverables: analysis.deliverables.filter(({ id }) => id !== d.id) })}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <input
                  type="text"
                  aria-label={`Yêu cầu ${d.title}`}
                  value={d.requirement}
                  onChange={(e) => updateDeliverable(idx, { requirement: e.target.value })}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
                {d.sourceQuote && (
                  <div className="text-xs text-slate-500 dark:text-slate-400">Nguồn: {d.sourceQuote}</div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Kỹ năng cần có (gắn với Rubric)
            </h2>
            <button
              type="button"
              onClick={addRequiredSkill}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm kỹ năng</span>
            </button>
          </div>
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
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                    <button type="button" className={REMOVE_CLASS} aria-label={`Xóa kỹ năng ${sk.name}`}
                      onClick={() => onChangeAnalysis({ ...analysis, requiredSkills: analysis.requiredSkills.filter(({ id }) => id !== sk.id) })}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea rows={2} className={FIELD_CLASS} aria-label={`Tầm quan trọng của ${sk.name}`}
                    value={sk.importance} onChange={(event) => updateRequiredSkill(idx, { importance: event.target.value })} />
                  {analysis.rubric.length > 0 && (
                    <fieldset className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
                      <legend className="mb-1">Rubric liên quan đến {sk.name}</legend>
                      {analysis.rubric.map((criterion) => (
                        <label key={criterion.id} className="flex items-center gap-1">
                          <input type="checkbox" checked={linked.includes(criterion)} onChange={(event) => {
                            const updated = event.target.checked ? [...linked, criterion] : linked.filter(({ id }) => id !== criterion.id);
                            updateRequiredSkill(idx, {
                              linkedRubricIds: updated.map(({ id }) => id),
                              linkedRubricNames: updated.map(({ name }) => name),
                            });
                          }} />
                          {criterion.name}
                        </label>
                      ))}
                    </fieldset>
                  )}
                  {sk.sourceQuote && <p className="text-xs text-slate-500 dark:text-slate-400">Nguồn: {sk.sourceQuote}</p>}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="grid gap-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-2">
        <div className="space-y-5">
          <TextFindings name="Mục tiêu" values={analysis.objectives} quotes={analysis.objectiveSourceQuotes}
            onChange={(objectives, objectiveSourceQuotes) => onChangeAnalysis({ ...analysis, objectives, objectiveSourceQuotes })} />
          <TextFindings name="Quy định" values={analysis.rules} quotes={analysis.ruleSourceQuotes}
            onChange={(rules, ruleSourceQuotes) => onChangeAnalysis({ ...analysis, rules, ruleSourceQuotes })} />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Các mốc thời hạn</h2>
            <button type="button" className={ADD_CLASS} onClick={() => onChangeAnalysis({
              ...analysis, deadlines: [...analysis.deadlines, { id: crypto.randomUUID(), label: 'Mốc mới', datetime: '', source: '' }],
            })}>
              <Plus className="h-3.5 w-3.5" /> Thêm thời hạn
            </button>
          </div>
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
                  <input type="text" className={FIELD_CLASS} aria-label={`Tên thời hạn ${dl.label}`}
                    value={dl.label} onChange={(event) => updateDeadline(dl.id, { label: event.target.value })} />
                  <button type="button" className={REMOVE_CLASS} aria-label={`Xóa thời hạn ${dl.label}`}
                    onClick={() => onChangeAnalysis({ ...analysis, deadlines: analysis.deadlines.filter(({ id }) => id !== dl.id) })}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input type="text" className={FIELD_CLASS} aria-label={`Thời điểm ${dl.label}`}
                    placeholder="DD/MM/YYYY HH:mm" value={dl.datetime}
                    onChange={(event) => updateDeadline(dl.id, { datetime: event.target.value })} />
                  <input type="text" className={FIELD_CLASS} aria-label={`Nguồn thời hạn ${dl.label}`}
                    placeholder="Nguồn thời hạn" value={dl.source}
                    onChange={(event) => updateDeadline(dl.id, { source: event.target.value })} />
                </div>
                {dl.sourceQuote && <p className="text-xs text-slate-500 dark:text-slate-400">Nguồn trích dẫn: {dl.sourceQuote}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
