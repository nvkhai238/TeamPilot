import { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { StepHeader } from './StepHeader.tsx';
import type { CompetitionAnalysis, SkillGapEntry, SkillGapStatus, TeamMember } from '../types/teampilot.ts';
import { summarizeSkillGapRisk } from '../utils/teampilotLogic.ts';

interface StepSkillGapProps {
  analysis: CompetitionAnalysis;
  skillGaps: SkillGapEntry[];
  members: TeamMember[];
  skillGapSource: 'ai' | 'demo' | 'computed' | null;
  isLoadingAi: boolean;
  aiError: string | null;
  hasTasks: boolean;
  onFallbackToDemo?: () => void;
  onRefreshWithAi: () => void;
  onGeneratePlan: () => void;
  onEditAnalysis: () => void;
  onEditTeam: () => void;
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

function getMatrixStatus(memberLevel: number, requiredLevel: number): SkillGapStatus {
  if (memberLevel >= requiredLevel) return 'Đủ';
  if (memberLevel === requiredLevel - 1 && memberLevel > 1) return 'Mỏng';
  return 'Thiếu';
}

export function StepSkillGap({
  analysis,
  skillGaps,
  members,
  skillGapSource,
  isLoadingAi,
  aiError,
  hasTasks,
  onFallbackToDemo,
  onRefreshWithAi,
  onGeneratePlan,
  onEditAnalysis,
  onEditTeam,
}: StepSkillGapProps) {
  const canAnalyze = analysis.requiredSkills.length > 0 && members.length > 0;
  const detailRef = useRef<HTMLElement>(null);
  const defaultSelected =
    skillGaps.find((g) => g.status === 'Thiếu')?.skillId ??
    skillGaps.find((g) => g.status === 'Mỏng')?.skillId ??
    skillGaps[0]?.skillId ??
    null;

  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  const selectedGap =
    skillGaps.find((g) => g.skillId === (selectedSkillId ?? defaultSelected)) ??
    skillGaps.find((g) => g.skillId === defaultSelected);
  const selectedMember = members.find((member) => member.id === selectedMemberId);
  const selectedLevel = selectedGap?.holders.find((holder) => holder.memberId === selectedMemberId)?.level ?? 0;

  const sufficientCount = skillGaps.filter((g) => g.status === 'Đủ').length;
  const thinCount = skillGaps.filter((g) => g.status === 'Mỏng').length;
  const missingCount = skillGaps.filter((g) => g.status === 'Thiếu').length;

  const { topGaps, criteria, totalPoints } = summarizeSkillGapRisk(skillGaps, analysis.requiredSkills, analysis.rubric);

  return (
    <div className="space-y-6">
      <StepHeader
        title="Đối chiếu kỹ năng (Skill Gap)"
        description={skillGapSource === 'ai' ? 'Ma trận từ hồ sơ đội · Giải thích từ AI' : skillGapSource === 'demo' ? 'Kết quả mẫu' : 'Đối chiếu theo hồ sơ đội'}
      >
        {canAnalyze && (
          <button type="button" onClick={onRefreshWithAi} disabled={isLoadingAi} className={skillGaps.length ? 'action-secondary' : 'action-primary'}>
            {isLoadingAi ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-4 shrink-0" aria-hidden="true" />}
            {isLoadingAi ? 'Đang phân tích' : aiError ? 'Thử phân tích lại' : 'Phân tích bằng AI'}
          </button>
        )}
        {members.length > 0 && (
          <button type="button" onClick={onGeneratePlan} disabled={isLoadingAi}
            className={canAnalyze && !skillGaps.length ? 'action-secondary' : 'action-primary'}>
            {hasTasks ? 'Mở kế hoạch' : 'Tạo kế hoạch'}
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </button>
        )}
      </StepHeader>

      <div role="status" className={isLoadingAi ? 'rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200' : 'sr-only'}>
        {isLoadingAi && 'AI đang phân tích mức độ đáp ứng và đề xuất cách bù kỹ năng.'}
      </div>

      {aiError && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <p><strong>Không thể phân tích Skill Gap bằng AI.</strong> {aiError}</p>
            {skillGaps.length > 0 && <p className="mt-1">Bạn vẫn có thể dùng ma trận hiện tại.</p>}
            {onFallbackToDemo && (
              <button type="button" onClick={onFallbackToDemo} className="mt-2 rounded font-semibold underline">
                Thay đề và đội bằng dữ liệu giả lập HACK@HUSTLY
              </button>
            )}
          </div>
        </div>
      )}

      {!isLoadingAi && (!canAnalyze || !skillGaps.length) && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <h2 className="text-base font-semibold">Chưa có ma trận kỹ năng</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {!members.length ? 'Thêm thành viên để đối chiếu với yêu cầu.' : !analysis.requiredSkills.length
              ? 'Thêm kỹ năng cần có trong phần phân tích đề.' : 'Chạy phân tích AI để cập nhật ma trận.'}
          </p>
          {!canAnalyze && (
            <button type="button" className={members.length ? 'action-secondary' : 'action-primary'}
              onClick={members.length ? onEditAnalysis : onEditTeam}>
              {members.length ? 'Chỉnh sửa phân tích đề' : 'Mở hồ sơ đội'}
            </button>
          )}
        </section>
      )}

      {canAnalyze && skillGaps.length > 0 && (
        <>
          {/* Summary strip */}
          <section aria-label="Tổng quan kỹ năng" className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Mức đáp ứng của đội</div>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 tabular-nums">
                <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400">{sufficientCount} Đủ</span>
                <span className="text-lg font-bold text-amber-700 dark:text-amber-400">{thinCount} Mỏng</span>
                <span className="text-lg font-bold text-red-700 dark:text-red-400">{missingCount} Thiếu</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {skillGaps.length} kỹ năng trong đề bài.
              </p>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Điểm rubric có nguy cơ bị ảnh hưởng
              </div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {totalPoints} điểm
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {criteria.length
                  ? criteria.map(({ name, weight }) => `${name} (${weight} điểm)`).join(', ')
                  : 'Chưa có tiêu chí rubric liên quan đến lỗ hổng.'}
              </p>
            </div>

            <div className="sm:col-span-2 xl:col-span-1">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Lỗ hổng cần ưu tiên</div>
              {topGaps.length > 0 ? (
                <ul className="mt-2 space-y-1 text-sm text-slate-600 dark:text-slate-300">
                  {topGaps.map((g, idx) => (
                    <li key={g.skillId} className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <button
                        type="button"
                        aria-controls="skill-gap-detail"
                        onClick={() => {
                          setSelectedSkillId(g.skillId);
                          setSelectedMemberId(null);
                          detailRef.current?.focus();
                        }}
                        className="rounded text-left font-medium text-slate-900 hover:text-blue-600 hover:underline dark:text-slate-100 dark:hover:text-blue-400"
                      >
                        {idx + 1}. {g.skillName}
                      </button>
                      <span
                        className={`shrink-0 font-mono font-semibold tabular-nums ${
                          g.status === 'Thiếu'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {g.status} · {g.bestTeamLevel}/{g.requiredLevel} · {g.rubricPointsAtRisk} điểm
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">
                  Không có kỹ năng nào ở mức Mỏng hoặc Thiếu.
                </p>
              )}
            </div>
          </section>

          {/* Main Matrix + Inspector */}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <h2 id="skill-gap-matrix" className="text-base font-semibold">Ma trận kỹ năng</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Chọn kỹ năng hoặc ô điểm để xem giải thích. Vuốt ngang nếu bảng rộng hơn màn hình.</p>
              <ul className="my-3 flex flex-wrap gap-3 text-sm">
                {(['Đủ', 'Mỏng', 'Thiếu'] as const).map((status) => {
                  const { icon: Icon, textClass } = getStatusMeta(status);
                  return <li key={status} className={`inline-flex items-center gap-1 ${textClass}`}><Icon className="size-4" aria-hidden="true" />{status}</li>;
                })}
              </ul>

              <div className="overflow-x-auto scroll-ps-36 rounded" tabIndex={0} role="region" aria-labelledby="skill-gap-matrix">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th scope="col" className="sticky left-0 z-10 w-36 min-w-32 bg-white py-2.5 pr-2 font-semibold dark:bg-slate-900">Kỹ năng và rubric</th>
                      <th scope="col" className="w-14 py-2.5 px-2 text-center font-semibold">Cần</th>
                      <th scope="col" className="w-20 py-2.5 px-2 text-center font-semibold">Đội</th>
                      {members.map((m) => (
                        <th scope="col" key={m.id} className="min-w-20 px-1.5 py-2.5 text-center font-semibold">
                          <div className="mx-auto max-w-28 wrap-anywhere text-slate-700 dark:text-slate-300" title={m.name}>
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
                          <th scope="row" className={`sticky left-0 z-10 py-3 pr-2 text-left ${isRowSelected ? 'bg-blue-50 dark:bg-slate-800' : 'bg-white dark:bg-slate-900'}`}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSkillId(gap.skillId);
                                setSelectedMemberId(null);
                              }}
                              aria-pressed={isRowSelected && selectedMemberId === null}
                              aria-controls="skill-gap-detail"
                              className="rounded text-left"
                            >
                              <div className="wrap-anywhere text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {gap.skillName}
                              </div>
                              <div className="mt-0.5 wrap-anywhere text-xs font-normal text-slate-600 dark:text-slate-300">
                                {gap.linkedRubricNames.join(', ') || 'Chung'}{' '}
                                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  ({gap.rubricPointsAtRisk}đ)
                                </span>
                              </div>
                            </button>
                          </th>
                          <td className="px-2 py-3 text-center font-mono text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                            {gap.requiredLevel}/5
                          </td>
                          <td className="px-2 py-3 text-center">
                            <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-semibold whitespace-nowrap ${meta.cellBg} ${meta.textClass}`}>
                              <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
                              {meta.label}
                            </span>
                          </td>
                          {members.map((m) => {
                            const holder = gap.holders.find((h) => h.memberId === m.id);
                            const lv = holder?.level ?? 0;
                            const cell = getStatusMeta(getMatrixStatus(lv, gap.requiredLevel));
                            const CellIcon = cell.icon;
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
                                  aria-label={`${gap.skillName} · ${m.name} · Mức ${lv}/5 · ${cell.label}`}
                                  aria-controls="skill-gap-detail"
                                  aria-pressed={isCellActive}
                                  className={`inline-flex min-h-10 w-full items-center justify-center gap-1 rounded-md border px-1 py-1.5 font-mono text-sm font-semibold tabular-nums ${cell.cellBg} ${cell.textClass} ${
                                    isCellActive
                                      ? 'ring-2 ring-blue-500 ring-offset-1 ring-offset-white dark:ring-offset-slate-900'
                                      : ''
                                  }`}
                                >
                                  <CellIcon className="size-3.5 shrink-0" aria-hidden="true" />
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
            <section ref={detailRef} id="skill-gap-detail" tabIndex={-1} aria-label="Giải thích kỹ năng" className="self-start rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              {selectedGap ? (
                <div className="space-y-4">
                  <div>
                    <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-slate-50">
                      {selectedGap.skillName}
                    </h2>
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

                  <div role="status" className="sr-only">
                    {selectedGap.skillName} · {selectedMember ? `${selectedMember.name} · Mức ${selectedLevel}/5` : selectedGap.status}. {selectedGap.explanation}
                  </div>
                  {selectedMember && (
                    <p className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200">
                      <strong>{selectedMember.name}</strong> đạt {selectedLevel}/5.
                      {' '}{selectedLevel >= selectedGap.requiredLevel
                        ? 'Đáp ứng mức yêu cầu.'
                        : `Cần thêm ${selectedGap.requiredLevel - selectedLevel} bậc để đạt yêu cầu.`}
                    </p>
                  )}

                  <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Vì sao chấm "{selectedGap.status}"?
                    </div>
                    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {selectedGap.explanation}
                    </p>
                  </div>

                  <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Người hỗ trợ và thời gian dự kiến
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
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
                    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {selectedGap.suggestedAction}
                    </p>
                  </div>

                  {selectedGap.recommendTeamMatching && (
                    <details key={selectedGap.skillId} className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800 dark:border-blue-700 dark:bg-blue-950/70 dark:text-blue-200">
                      <summary className="cursor-pointer font-semibold">
                        <UserPlus className="mr-1 inline h-4 w-4" aria-hidden="true" />
                        Tìm đồng đội qua Hustly Team Matching (Minh họa)
                      </summary>
                      <p className="mt-2">Bộ lọc minh họa: {selectedGap.skillName}, tối thiểu mức {selectedGap.requiredLevel}/5.</p>
                      <p className="mt-1">Bản minh họa chưa kết nối với Hustlyspace.</p>
                    </details>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Chọn một kỹ năng trong bảng để xem giải thích.
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
