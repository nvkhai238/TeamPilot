import { Info } from 'lucide-react';
import { SYNTHETIC_ORGANIZER_TEAMS } from '../data/demoHackHustly.ts';

interface OrganizerOverviewProps {
  currentTeamProgress: number;
}

export function OrganizerOverview({ currentTeamProgress }: OrganizerOverviewProps) {
  const rows = SYNTHETIC_ORGANIZER_TEAMS.map((row, idx) =>
    idx === 0 ? { ...row, progressPercent: currentTeamProgress } : row
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="text-xs font-medium text-amber-700 dark:text-amber-300">
          Dữ liệu tổng hợp giả lập (P1 · Minh họa góc nhìn Ban Tổ Chức)
        </div>
        <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Tổng quan tiến độ & nhu cầu hỗ trợ của các đội
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Giúp Ban Tổ Chức và Mentor kịp thời nhận diện đội đang thiếu kỹ năng hoặc cần hỗ trợ trước giờ khóa cổng. Tuyệt đối không dùng để loại đội tự động.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/50 dark:text-blue-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <span>
          Toàn bộ danh sách dưới đây là dữ liệu giả lập phục vụ demo. Chỉ số của đội Next404 phản ánh trực tiếp tiến độ từ Kanban hiện tại của bạn.
        </span>
      </div>

      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="py-2.5 pr-4 font-medium">Đội thi (Giả lập)</th>
              <th className="py-2.5 pr-4 font-medium">Bảng</th>
              <th className="py-2.5 pr-4 text-right font-medium">Tiến độ Kanban</th>
              <th className="py-2.5 pr-4 font-medium">Điểm nghẽn kỹ năng</th>
              <th className="py-2.5 pr-4 font-medium">Trạng thái hạn nộp</th>
              <th className="py-2.5 font-medium">Yêu cầu hỗ trợ Mentor</th>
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
                <td className="py-3 text-slate-600 dark:text-slate-300">{row.supportRequest}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
