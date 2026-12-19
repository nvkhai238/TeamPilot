import { useState } from 'react';
import { ArrowRight, Sparkles, Trash2, UserPlus } from 'lucide-react';
import { MemberCvImport } from './MemberCvImport.tsx';
import { StepFooterNav } from './StepFooterNav.tsx';
import { StepHeader } from './StepHeader.tsx';
import type { RequiredSkill, TeamMember } from '../types/teampilot.ts';
import { getMemberSkillLevel, mergeMemberSkill, normalizeSkillName } from '../utils/teampilotLogic.ts';

interface StepTeamProfileProps {
  members: TeamMember[];
  requiredSkills: RequiredSkill[];
  planningDays: number;
  onChangeMembers: (members: TeamMember[]) => void;
  onBackStep?: () => void;
  onRunSkillGap: () => void;
}

export function StepTeamProfile({
  members,
  requiredSkills,
  planningDays,
  onChangeMembers,
  onBackStep,
  onRunSkillGap,
}: StepTeamProfileProps) {
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('');
  const [cvMemberId, setCvMemberId] = useState<string | null>(null);

  const totalHoursPerDay = members.reduce(
    (sum, m) => sum + (Number(m.availableHoursPerDay) || 0),
    0
  );
  const totalSprintCapacity = totalHoursPerDay * Math.max(1, planningDays);

  const requiredSkillNames = new Set(requiredSkills.map(({ name }) => normalizeSkillName(name)));
  const knownSkills = new Map<string, string>();
  if (cvMemberId) {
    for (const name of [
      ...requiredSkills.map((skill) => skill.name),
      ...members.flatMap(({ skills }) => skills.map((skill) => skill.skillName)),
    ]) {
      const key = normalizeSkillName(name);
      if (key && !knownSkills.has(key)) knownSkills.set(key, name);
    }
  }

  const updateMemberField = (memberId: string, patch: Partial<TeamMember>) => {
    onChangeMembers(
      members.map((m) => (m.id === memberId ? { ...m, ...patch } : m))
    );
  };

  const updateMemberSkillLevel = (memberId: string, skillName: string, level: number) => {
    const member = members.find(({ id }) => id === memberId);
    if (member) updateMemberField(memberId, { skills: mergeMemberSkill(member.skills, skillName, level) });
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newMemberName.trim();
    if (!trimmedName) return;

    const newMember: TeamMember = {
      id: `mem-${crypto.randomUUID()}`,
      name: trimmedName,
      preferredRole: newMemberRole.trim() || 'Thành viên hỗ trợ',
      availableHoursPerDay: 5,
      isSynthetic: true,
      skills: [],
    };

    onChangeMembers([...members, newMember]);
    setNewMemberName('');
    setNewMemberRole('');
  };

  const removeMember = (memberId: string) => {
    if (members.length <= 1) return;
    if (cvMemberId === memberId) setCvMemberId(null);
    onChangeMembers(members.filter((m) => m.id !== memberId));
  };

  const addMemberSkill = (event: React.FormEvent<HTMLFormElement>, member: TeamMember) => {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.querySelector<HTMLInputElement>('input[name="skillName"]');
    if (!input) return;
    const skillName = input.value.trim();
    const normalized = normalizeSkillName(skillName);
    if (!normalized || requiredSkillNames.has(normalized) ||
      member.skills.some((skill) => normalizeSkillName(skill.skillName) === normalized)) {
      input.setCustomValidity(normalized ? 'Kỹ năng này đã có trong danh sách.' : 'Nhập tên kỹ năng.');
      input.reportValidity();
      return;
    }
    updateMemberSkillLevel(member.id, skillName, 1);
    form.reset();
  };

  return (
    <div className="space-y-6">
      <StepHeader title="Hồ sơ đội" description={
        members.length > 0 && <>
          {members.length} thành viên · {totalHoursPerDay} giờ/ngày · {totalSprintCapacity} giờ trong {planningDays} ngày
        </>
      }>
        {members.length > 0 && (
          <button type="button" onClick={onRunSkillGap} className="action-primary">
            Đối chiếu Skill Gap <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </button>
        )}
      </StepHeader>

      <section className="grid gap-4 md:grid-cols-2" aria-label="Thành viên">
        {members.map((member) => (
          <section
            key={member.id}
            aria-label={member.name}
            className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={`name-${member.id}`}
                      className="block text-xs text-slate-500 dark:text-slate-400"
                    >
                      Thành viên
                    </label>
                    <input
                      id={`name-${member.id}`}
                      type="text"
                      value={member.name}
                      onChange={(e) =>
                        updateMemberField(member.id, { name: e.target.value })
                      }
                      className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`role-${member.id}`}
                      className="block text-xs text-slate-500 dark:text-slate-400"
                    >
                      Vai trò mong muốn
                    </label>
                    <input
                      id={`role-${member.id}`}
                      type="text"
                      value={member.preferredRole}
                      onChange={(e) =>
                        updateMemberField(member.id, { preferredRole: e.target.value })
                      }
                      className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeMember(member.id)}
                  disabled={members.length <= 1}
                  aria-label={`Xóa thành viên ${member.name}`}
                  className="mt-4 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Mục tiêu cá nhân
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Ví dụ: Tập trình bày demo trước ban giám khảo"
                  value={member.goal ?? ''}
                  onChange={(event) => updateMemberField(member.id, { goal: event.target.value })}
                  className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                <label htmlFor={`hours-${member.id}`} className="font-medium text-slate-700 dark:text-slate-300">
                  Số giờ rảnh mỗi ngày
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={`hours-${member.id}`}
                    type="number"
                    min={0}
                    max={24}
                    step={0.5}
                    value={member.availableHoursPerDay}
                    onChange={(e) =>
                      updateMemberField(member.id, {
                        availableHoursPerDay: Math.max(
                          0,
                          Math.min(24, Number(e.target.value) || 0)
                        ),
                      })
                    }
                    className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    giờ/ngày · tổng {member.availableHoursPerDay * planningDays}h
                  </span>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Kỹ năng (mức 1 đến 5)</div>
                  <button
                    type="button"
                    aria-expanded={cvMemberId === member.id}
                    aria-controls={cvMemberId === member.id ? `cv-${member.id}` : undefined}
                    onClick={() => setCvMemberId(cvMemberId === member.id ? null : member.id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/70"
                  >
                    <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                    Điền từ CV
                  </button>
                </div>
                {cvMemberId === member.id && (
                  <MemberCvImport
                    id={`cv-${member.id}`}
                    member={member}
                    knownSkills={[...knownSkills.values()]}
                    onApply={(patch) => {
                      updateMemberField(member.id, patch);
                      setCvMemberId(null);
                    }}
                  />
                )}
                <div className="space-y-2">
                  {[
                    ...requiredSkills.map(({ id, name }) => ({ id, skillName: name, additional: false })),
                    ...member.skills
                      .filter(({ skillName }) => !requiredSkillNames.has(normalizeSkillName(skillName)))
                      .map(({ skillName }) => ({ id: skillName, skillName, additional: true })),
                  ].map(({ id, skillName, additional }) => {
                    const currentLevel = getMemberSkillLevel(member, skillName);
                    return (
                      <div
                        key={id}
                        className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm"
                      >
                        <span className="min-w-0 wrap-anywhere font-medium text-slate-800 dark:text-slate-200">
                          {skillName}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          <select
                            value={currentLevel}
                            onChange={(event) => updateMemberSkillLevel(member.id, skillName, Number(event.target.value))}
                            aria-label={`Mức ${skillName} của ${member.name}`}
                            className="min-h-9 rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold tabular-nums text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                          >
                            <option value={0} disabled>Chưa đặt</option>
                            {[1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level}/5</option>)}
                          </select>
                          {additional && (
                            <button
                              type="button"
                              aria-label={`Xóa kỹ năng ${skillName} của ${member.name}`}
                              className="rounded p-2 text-slate-600 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                              onClick={() => updateMemberField(member.id, { skills: member.skills.filter((skill) => skill.skillName !== skillName) })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <form className="flex items-center gap-2" onSubmit={(event) => addMemberSkill(event, member)}>
                  <input name="skillName" required placeholder="Tên kỹ năng"
                    aria-label={`Kỹ năng mới của ${member.name}`}
                    onInput={(event) => event.currentTarget.setCustomValidity('')}
                    className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" />
                  <button type="submit" className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                    Thêm kỹ năng
                  </button>
                </form>
              </div>
            </div>
          </section>
        ))}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        {!members.length && <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Thêm thành viên đầu tiên để đối chiếu kỹ năng.</p>}
        <form onSubmit={handleAddMember} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <div>
            <label htmlFor="new-member-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tên thành viên giả lập
            </label>
            <input
              id="new-member-name"
              type="text"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              placeholder="Ví dụ: Khánh Linh (Giả lập)"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <div>
            <label htmlFor="new-member-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Vai trò mong muốn
            </label>
            <input
              id="new-member-role"
              type="text"
              value={newMemberRole}
              onChange={(e) => setNewMemberRole(e.target.value)}
              placeholder="Ví dụ: Video & Storytelling"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={!newMemberName.trim()}
              className={members.length ? 'action-secondary w-full' : 'action-primary w-full'}
            >
              <UserPlus className="h-4 w-4" />
              <span>Thêm thành viên</span>
            </button>
          </div>
        </form>
      </section>

      <StepFooterNav
        backLabel="Quay lại phân tích đề"
        onBack={onBackStep}
        nextLabel={members.length > 0 ? 'Đối chiếu Skill Gap' : undefined}
        onNext={members.length > 0 ? onRunSkillGap : undefined}
      />
    </div>
  );
}
