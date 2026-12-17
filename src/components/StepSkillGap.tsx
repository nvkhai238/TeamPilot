import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  UserPlus,
  X,
} from 'lucide-react';
import type { SkillGapEntry, SkillGapStatus, TeamMember } from '../types/teampilot.ts';

interface StepSkillGapProps {
  skillGaps: SkillGapEntry[];
  members: TeamMember[];
  skillGapSource: 'ai' | 'demo' | 'computed' | null;
  isLoadingAi: boolean;
  aiError: string | null;
  planError: string | null;
  hasTasks: boolean;
  onFallbackToDemo?: () => void;
  onRefreshWithAi: () => void;
  onGeneratePlan: () => void;
  isGeneratingPlan: boolean;
}

function getStatusMeta(status: SkillGapStatus) {
  if (status === 'Đủ') {
    return {
      icon: CheckCircle2,
      textClass: 'text-emerald-700 dark:text-emerald-300',
      cellBg: 'border-emerald-200 bg-emerald-50 dark:border-emerald-800/80 dark:bg-emerald-950/60',
      label: 'Đủ',
    };
  }
  if (status === 'Mỏng') {
    return {
      icon: AlertTriangle,
      textClass: 'text-amber-700 dark:text-amber-300',
      cellBg: 'border-amber-200 bg-amber-50 dark:border-amber-800/80 dark:bg-amber-950/60',
      label: 'Mỏng',
    };
  }
  return {
    icon: AlertCircle,
    textClass: 'text-red-700 dark:text-red-300',
    cellBg: 'border-red-200 bg-red-50 dark:border-red-800/80 dark:bg-red-950/60',
    label: 'Thiếu',
  };
}

function getMatrixCellStyle(memberLevel: number, requiredLevel: number): string {
  if (memberLevel >= requiredLevel) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200';
  }
  if (memberLevel === requiredLevel - 1 && memberLevel > 1) {
    return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200';
  }
  return 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/70 dark:text-red-200';
}

export function StepSkillGap({
  skillGaps,
  members,
  skillGapSource,
  isLoadingAi,
  aiError,
  planError,
  hasTasks,
  onFallbackToDemo,
  onRefreshWithAi,
  onGeneratePlan,
  isGeneratingPlan,
}: StepSkillGapProps) {
  const defaultSelected =
    skillGaps.find((g) => g.status === 'Thiếu')?.skillId ??
    skillGaps.find((g) => g.status === 'Mỏng')?.skillId ??
    skillGaps[0]?.skillId ??
    null;

  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(defaultSelected);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [teamMatchingSkill, setTeamMatchingSkill] = useState<SkillGapEntry | null>(null);

  const selectedGap =
    skillGaps.find((g) => g.skillId === selectedSkillId) ?? skillGaps[0] ?? null;

  const sufficientCount = skillGaps.filter((g) => g.status === 'Đủ').length;
  const thinCount = skillGaps.filter((g) => g.status === 'Mỏng').length;
  const missingCount = skillGaps.filter((g) => g.status === 'Thiếu').length;

  const topGaps = [...skillGaps]
    .filter((g) => g.status !== 'Đủ')
    .sort((a, b) => {
      const rank = { Thiếu: 0, Mỏng: 1, Đủ: 2 };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return b.rubricPointsAtRisk - a.rubricPointsAtRisk;
    })
    .slice(0, 3);

  const totalRubricAtRisk = skillGaps.reduce(
    (sum, g) => Math.max(sum, g.rubricPointsAtRisk),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Đánh giá:{' '}
              {skillGapSource === 'ai'
                ? 'AI kết hợp đối chiếu ma trận'
                : skillGapSource === 'demo'
                ? 'Dữ liệu giả lập HACK@HUSTLY'
                : 'Tính toán trực tiếp từ hồ sơ đội'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Bấm vào bất kỳ hàng hoặc ô nào trong bảng để xem chi tiết</span>
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Phân tích Skill Gap theo Rubric cuộc thi
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRefreshWithAi}
            disabled={!skillGaps.length || isLoadingAi || isGeneratingPlan}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            {isLoadingAi ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>Phân tích bằng AI</span>
          </button>
          <button
            type="button"
            onClick={onGeneratePlan}
            disabled={isGeneratingPlan || isLoadingAi}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 dark:hover:bg-blue-500 whitespace-nowrap"
          >
            {isGeneratingPlan ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Đang lập kế hoạch...</span>
              </>
            ) : (
              <>
                <span>{hasTasks ? 'Mở Kế hoạch & Phân công' : 'Tạo Kế hoạch & Phân công'}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {(aiError || planError) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-4 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            {aiError && <p>Không thể phân tích Skill Gap bằng AI. {aiError} Ma trận hiện tại vẫn dùng được.</p>}
            {planError && <p>Không thể tạo kế hoạch bằng AI. {planError}</p>}
            {onFallbackToDemo && (
              <button type="button" onClick={onFallbackToDemo} className="mt-2 font-semibold underline">
                Dùng dữ liệu giả lập HACK@HUSTLY thay cho đề và đội hiện tại
              </button>
            )}
          </div>
        </div>
      )}

      {/* Summary strip */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Tổng quan phủ kỹ năng</div>
          <div className="mt-2 flex items-baseline gap-4 font-mono tabular-nums">
            <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{sufficientCount} Đủ</span>
            <span className="text-lg font-bold text-amber-600 dark:text-amber-400">{thinCount} Mỏng</span>
            <span className="text-lg font-bold text-red-600 dark:text-red-400">{missingCount} Thiếu</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Trên tổng {skillGaps.length} kỹ năng cốt lõi trích xuất từ đề bài.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Điểm Rubric chịu rủi ro cao nhất
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {totalRubricAtRisk} điểm
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {topGaps[0]
              ? `Tác động từ lỗ hổng "${skillGaps.find((gap) => gap.status !== 'Đủ' && gap.rubricPointsAtRisk === totalRubricAtRisk)?.skillName}".`
              : skillGaps.length ? 'Đội hiện đang phủ đều các kỹ năng yêu cầu.' : 'Chưa có kỹ năng yêu cầu từ đề bài.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Top 3 lỗ hổng cần lưu ý</div>
          {topGaps.length > 0 ? (
            <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {topGaps.map((g, idx) => (
                <li key={g.skillId} className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSkillId(g.skillId);
                      setSelectedMemberId(null);
                    }}
                    className="truncate text-left font-medium text-slate-900 hover:text-blue-600 hover:underline dark:text-slate-100 dark:hover:text-blue-400"
                  >
                    {idx + 1}. {g.skillName}
                  </button>
                  <span
                    className={`shrink-0 font-mono font-semibold tabular-nums ${
                      g.status === 'Thiếu'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {g.status} · {g.bestTeamLevel}/{g.requiredLevel}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">
              Không có kỹ năng nào ở mức Mỏng hoặc Thiếu.
            </p>
          )}
        </div>
      </section>

      {/* Main Matrix + Inspector */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Ma trận Kỹ năng × Thành viên (Heatmap)
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-3 w-3 rounded-sm border border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950"
                  aria-hidden="true"
                />
                <span>Đạt yêu cầu (≥ cần)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-3 w-3 rounded-sm border border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950"
                  aria-hidden="true"
                />
                <span>Sát ngưỡng (cận dưới)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-3 w-3 rounded-sm border border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-950"
                  aria-hidden="true"
                />
                <span>Thiếu hụt (≤ 1 hoặc hụt ≥ 2 bậc)</span>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Kỹ năng & Rubric ảnh hưởng</th>
                  <th className="w-16 py-2.5 px-2 text-center font-medium">Cần</th>
                  <th className="w-24 py-2.5 px-2 text-center font-medium">Đánh giá</th>
                  {members.map((m) => (
                    <th key={m.id} className="min-w-[84px] py-2.5 px-1.5 text-center font-medium">
                      <div className="mx-auto max-w-[100px] truncate text-slate-700 dark:text-slate-300" title={m.name}>
                        {m.name.replace(' (Giả lập)', '')}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {skillGaps.map((gap) => {
                  const meta = getStatusMeta(gap.status);
                  const StatusIcon = meta.icon;
                  const isRowSelected = selectedGap?.skillId === gap.skillId;

                  return (
                    <tr
                      key={gap.skillId}
                      className={`transition-colors ${
                        isRowSelected
                          ? 'bg-blue-50/70 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSkillId(gap.skillId);
                            setSelectedMemberId(null);
                          }}
                          className="text-left focus-visible:outline-2 focus-visible:outline-blue-500"
                        >
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {gap.skillName}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {gap.linkedRubricNames.join(', ') || 'Chung'}{' '}
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              ({gap.rubricPointsAtRisk}đ)
                            </span>
                          </div>
                        </button>
                      </td>
                      <td className="px-2 py-3 text-center font-mono text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                        {gap.requiredLevel}/5
                      </td>
                      <td className="px-2 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSkillId(gap.skillId);
                            setSelectedMemberId(null);
                          }}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-semibold whitespace-nowrap ${meta.cellBg} ${meta.textClass}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>{meta.label}</span>
                        </button>
                      </td>
                      {members.map((m) => {
                        const holder = gap.holders.find((h) => h.memberId === m.id);
                        const lv = holder?.level ?? 0;
                        const cellClass = getMatrixCellStyle(lv, gap.requiredLevel);
                        const isCellActive =
                          isRowSelected && selectedMemberId === m.id;
                        return (
                          <td key={m.id} className="px-1.5 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSkillId(gap.skillId);
                                setSelectedMemberId(m.id);
                              }}
                              aria-label={`${gap.skillName} - ${m.name}: mức ${lv}/5`}
                              className={`w-full rounded-md border py-2 font-mono text-sm font-semibold tabular-nums transition-transform hover:scale-[1.03] ${cellClass} ${
                                isCellActive
                                  ? 'ring-2 ring-blue-500 ring-offset-1 ring-offset-white dark:ring-offset-slate-900'
                                  : ''
                              }`}
                            >
                              {lv}/5
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Inspector Panel */}
        <aside className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
          {selectedGap ? (
            <div className="space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Chi tiết giải trình & hướng xử lý
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-slate-50">
                  {selectedGap.skillName}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-mono tabular-nums">
                    Yêu cầu: {selectedGap.requiredLevel}/5
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Cao nhất đội: {selectedGap.bestTeamLevel}/5
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    Rủi ro: {selectedGap.rubricPointsAtRisk} điểm rubric
                  </span>
                </div>
              </div>

              {selectedMemberId && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200">
                  Đang chọn:{' '}
                  <strong className="text-blue-900 dark:text-blue-100">
                    {members.find((m) => m.id === selectedMemberId)?.name}
                  </strong>{' '}
                  — mức{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {selectedGap.holders.find((h) => h.memberId === selectedMemberId)
                      ?.level ?? 0}
                    /5
                  </span>
                  .
                </div>
              )}

              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Vì sao chấm "{selectedGap.status}"?
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {selectedGap.explanation}
                </p>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Ai có thể đỡ & chi phí thời gian
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                  <div>{selectedGap.coverSuggestion.note}</div>
                  {selectedGap.coverSuggestion.extraHoursNeeded > 0 && (
                    <div className="mt-1.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      Dự trù thêm: +{selectedGap.coverSuggestion.extraHoursNeeded} giờ
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Hành động khuyến nghị
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {selectedGap.suggestedAction}
                </p>
              </div>

              {selectedGap.recommendTeamMatching && (
                <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setTeamMatchingSkill(selectedGap)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-700/80 dark:bg-blue-950/70 dark:text-blue-200 dark:hover:bg-blue-900/70 whitespace-nowrap"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>Tìm thêm thành viên qua Hustly Team Matching</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Chọn một kỹ năng trong bảng để xem giải thích.
            </div>
          )}
        </aside>
      </div>

      {/* Concept modal for Hustly Team Matching loop */}
      {teamMatchingSkill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 dark:bg-slate-950/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="team-matching-modal-title"
        >
          <div className="w-full max-w-lg space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  Vòng lặp quay lại Hustlyspace (Minh họa tích hợp)
                </div>
                <h2 id="team-matching-modal-title" className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-50">
                  Yêu cầu tìm thêm thành viên trên Hustly Team Matching
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTeamMatchingSkill(null)}
                aria-label="Đóng hộp thoại"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300">
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">Kỹ năng cần bổ sung: </span>
                {teamMatchingSkill.skillName} (tối thiểu mức {teamMatchingSkill.requiredLevel}/5)
              </div>
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">Tiêu chí rubric bảo vệ: </span>
                {teamMatchingSkill.linkedRubricNames.join(', ')} ({teamMatchingSkill.rubricPointsAtRisk} điểm)
              </div>
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">Ghi chú phối hợp: </span>
                {teamMatchingSkill.coverSuggestion.note}
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Lưu ý: Bản MVP chưa kết nối trực tiếp tài khoản Hustlyspace. Trong quy trình thật, bấm nút này sẽ mở bộ lọc Hustly Team Matching với kỹ năng "{teamMatchingSkill.skillName}" được điền sẵn.
            </p>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setTeamMatchingSkill(null)}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 dark:hover:bg-blue-500 whitespace-nowrap"
              >
                Đã hiểu, quay lại TeamPilot
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
