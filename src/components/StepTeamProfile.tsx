import { useState } from 'react';
import { ArrowRight, Trash2, UserPlus } from 'lucide-react';
import type { RequiredSkill, TeamMember } from '../types/teampilot.ts';
import { getMemberSkillLevel, normalizeSkillName } from '../utils/teampilotLogic.ts';

interface StepTeamProfileProps {
  members: TeamMember[];
  requiredSkills: RequiredSkill[];
  planningDays: number;
  isDemoMode: boolean;
  onChangeMembers: (members: TeamMember[]) => void;
  onRunSkillGap: () => void;
}

export function StepTeamProfile({
  members,
  requiredSkills,
  planningDays,
  isDemoMode,
  onChangeMembers,
  onRunSkillGap,
}: StepTeamProfileProps) {
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('');

  const totalHoursPerDay = members.reduce(
    (sum, m) => sum + (Number(m.availableHoursPerDay) || 0),
    0
  );
  const totalSprintCapacity = totalHoursPerDay * Math.max(1, planningDays);

  const requiredSkillNames = new Set(requiredSkills.map(({ name }) => normalizeSkillName(name)));

  const updateMemberField = (memberId: string, patch: Partial<TeamMember>) => {
    onChangeMembers(
      members.map((m) => (m.id === memberId ? { ...m, ...patch } : m))
    );
  };

  const updateMemberSkillLevel = (memberId: string, skillName: string, level: number) => {
    onChangeMembers(
      members.map((m) => {
        if (m.id !== memberId) return m;
        const targetNorm = normalizeSkillName(skillName);
        const existingIdx = m.skills.findIndex(
          (s) => normalizeSkillName(s.skillName) === targetNorm
        );
        const nextSkills = [...m.skills];
        if (existingIdx >= 0) {
          nextSkills[existingIdx] = { ...nextSkills[existingIdx], level };
        } else {
          nextSkills.push({ skillName, level });
        }
        return { ...m, skills: nextSkills };
      })
    );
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
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{members.length} thành viên</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              Quỹ giờ đội: {totalHoursPerDay}h/ngày ({totalSprintCapacity}h trong {planningDays} ngày)
            </span>
            {(isDemoMode || members.some((member) => member.isSynthetic)) && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-amber-700 dark:text-amber-300">Dữ liệu giả lập</span>
              </>
            )}
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Hồ sơ năng lực & quỹ giờ của đội
          </h1>
        </div>
        <button
          type="button"
          onClick={onRunSkillGap}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
        >
          <span>Đối chiếu Skill Gap</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <form onSubmit={handleAddMember} className="grid gap-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-4">
            <label htmlFor="new-member-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tên thành viên giả lập
            </label>
            <input
              id="new-member-name"
              type="text"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              placeholder="Ví dụ: Khánh Linh (Giả lập)"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="new-member-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Vai trò mong muốn
            </label>
            <input
              id="new-member-role"
              type="text"
              value={newMemberRole}
              onChange={(e) => setNewMemberRole(e.target.value)}
              placeholder="Ví dụ: Video & Storytelling"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={!newMemberName.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4" />
              <span>Thêm thành viên</span>
            </button>
          </div>
        </form>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {members.map((member) => (
          <section
            key={member.id}
            className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="grid flex-1 gap-2 sm:grid-cols-2">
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

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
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
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Kỹ năng (mức 1 đến 5)
                </div>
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
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200" title={skillName}>
                          {skillName}
                        </span>
                        <div className="flex items-center gap-1 shrink-0" role="group" aria-label={`${skillName} của ${member.name}`}>
                          {[1, 2, 3, 4, 5].map((lv) => (
                            <button
                              key={lv}
                              type="button"
                              onClick={() => updateMemberSkillLevel(member.id, skillName, lv)}
                              aria-label={`${skillName} mức ${lv}`}
                              aria-pressed={currentLevel === lv}
                              className={`h-7 w-7 rounded-md font-mono text-xs font-semibold tabular-nums transition-colors ${
                                currentLevel === lv
                                  ? 'bg-blue-600 text-white'
                                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                              }`}
                            >
                              {lv}
                            </button>
                          ))}
                          {additional && (
                            <button
                              type="button"
                              aria-label={`Xóa kỹ năng ${skillName} của ${member.name}`}
                              className="rounded p-1 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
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
      </div>
    </div>
  );
}
