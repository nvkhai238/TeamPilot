import { StepHeader } from './StepHeader.tsx';
import { SYNTHETIC_ORGANIZER_TEAMS } from '../data/demoHackHustly.ts';

export function OrganizerOverview() {
  const rows = SYNTHETIC_ORGANIZER_TEAMS;
  const averageProgress = Math.round(rows.reduce((sum, row) => sum + row.progressPercent, 0) / rows.length);
  const supportCount = rows.filter(({ supportRequest }) => Boolean(supportRequest)).length;

  return (
    <div className="space-y-6">
      <StepHeader title="Tổng quan ban tổ chức" description="Dữ liệu giả lập" />
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <dl className="grid gap-3 text-sm text-slate-600 dark:text-slate-300 sm:grid-cols-3">
          <div><dt>Đội tham gia</dt><dd className="font-semibold">{rows.length}</dd></div>
          <div><dt>Tiến độ trung bình</dt><dd className="font-semibold">{averageProgress}%</dd></div>
          <div><dt>Đội cần hỗ trợ</dt><dd className="font-semibold">{supportCount}</dd></div>
        </dl>
      </div>

      <section tabIndex={0} aria-label="Tiến độ các đội giả lập" className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th scope="col" className="py-2.5 pr-4 font-medium">Đội thi (Giả lập)</th>
              <th scope="col" className="py-2.5 pr-4 font-medium">Bảng</th>
              <th scope="col" className="py-2.5 pr-4 text-right font-medium">Tiến độ Kanban</th>
              <th scope="col" className="py-2.5 pr-4 font-medium">Điểm nghẽn kỹ năng</th>
              <th scope="col" className="py-2.5 pr-4 font-medium">Trạng thái hạn nộp</th>
              <th scope="col" className="py-2.5 font-medium">Yêu cầu hỗ trợ Mentor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {rows.map((row) => (
              <tr key={row.teamName} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-slate-100">{row.teamName}</td>
                <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{row.track}</td>
                <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {row.progressPercent}%
                </td>
                <td className="py-3 pr-4 text-slate-700 dark:text-slate-200">{row.criticalGap}</td>
                <td className="py-3 pr-4 text-slate-700 dark:text-slate-200">{row.deadlineStatus}</td>
                <td className="py-3 text-slate-600 dark:text-slate-300">{row.supportRequest ?? 'Không có yêu cầu hỗ trợ'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
