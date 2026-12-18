import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { AiTrace, AiTraceStep } from '../types/teampilot.ts';

const outcomeLabels: Record<AiTraceStep['outcome'], string> = {
  ok: 'Có phản hồi',
  http_error: 'Lỗi HTTP',
  empty: 'Phản hồi trống',
  network_error: 'Lỗi kết nối',
};

export function AiTracePanel({ trace }: { trace: AiTrace }) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const slowestMs = trace.steps.reduce((max, step) => Math.max(max, step.latencyMs), 1);
  const firstProvider = trace.steps[0]?.provider;

  return (
    <section className="rounded-xl border border-slate-200 bg-white text-sm dark:border-slate-800 dark:bg-slate-900">
      <h2>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded(!expanded)}
          className="flex w-full min-w-0 items-start gap-2 rounded-xl px-4 py-3 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 dark:hover:bg-slate-800"
        >
          <ChevronDown className={`mt-0.5 size-4 shrink-0 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-semibold">AI Trace</span>
            <span className="wrap-anywhere text-slate-600 dark:text-slate-300">
              {trace.finalProvider ? `Mô hình trả lời: ${trace.finalProvider} · ${trace.finalModel}` : 'Chưa có mô hình trả lời'}
            </span>
            {trace.usedFallback && <span className="rounded bg-amber-100 px-1.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">Dự phòng</span>}
          </span>
        </button>
      </h2>
      <div id={detailsId} hidden={!expanded} className="space-y-3 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
        <dl className="flex flex-wrap gap-x-5 gap-y-2">
          <div className="flex gap-2"><dt className="font-medium">Tổng thời gian</dt><dd>{trace.totalMs} ms</dd></div>
          <div className="flex gap-2"><dt className="font-medium">Lần thử</dt><dd>{trace.attempts.length}</dd></div>
        </dl>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-slate-600 dark:text-slate-300">
          {trace.attempts.map(({ attempt, validation }) => (
            <li key={attempt}>Lần thử {attempt}: {validation === 'passed' ? 'Hợp lệ' : 'Kiểm tra thất bại'}</li>
          ))}
        </ul>
        <ol className="divide-y divide-slate-200 dark:divide-slate-800">
          {trace.steps.map(({ provider, model, keyIndex, status, latencyMs, jsonFallback, outcome }, index) => (
            <li key={index} className="space-y-1.5 py-2">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-medium">{provider}</span>
                <span className="wrap-anywhere text-slate-600 dark:text-slate-300">{model}</span>
                {keyIndex !== undefined && <span>Khóa #{keyIndex}</span>}
                {(jsonFallback || provider !== firstProvider) && (
                  <span className="rounded bg-amber-100 px-1.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                    {jsonFallback ? 'Dự phòng JSON' : 'Dự phòng'}
                  </span>
                )}
                <span>{typeof status === 'number' ? `HTTP ${status} · ${outcomeLabels[outcome]}` : status === 'timeout' ? 'Hết thời gian chờ' : 'Lỗi kết nối'}</span>
                <span className="ml-auto whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">{latencyMs} ms</span>
              </div>
              <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-full rounded-full bg-blue-500 dark:bg-blue-400" style={{ width: `${(latencyMs / slowestMs) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
