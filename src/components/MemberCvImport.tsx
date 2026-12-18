import { useEffect, useId, useRef, useState } from 'react';
import type { ExtractedSkill, ExtractedSkillProfile, TeamMember } from '../types/teampilot.ts';
import { fetchAiResult } from '../utils/aiRequest.ts';
import { readPdfUpload, type PdfUpload } from '../utils/briefUpload.ts';
import { mergeMemberSkill } from '../utils/teampilotLogic.ts';
import { MAX_CV_TEXT_CHARS } from '../utils/teampilotValidation.ts';
import { AiFeedback } from './AiFeedback.tsx';

type ReviewedSkill = ExtractedSkill & { checked: boolean; levelEdited?: boolean };
type Review = Omit<ExtractedSkillProfile, 'skills'> & { skills: ReviewedSkill[] };

interface MemberCvImportProps {
  id: string;
  member: TeamMember;
  knownSkills: string[];
  onApply: (patch: Partial<TeamMember>) => void;
}

export function MemberCvImport({ id, member, knownSkills, onApply }: MemberCvImportProps) {
  const textId = useId();
  const [text, setText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pdf, setPdf] = useState<PdfUpload | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  useEffect(() => () => requestRef.current?.abort(), []);

  const clearPdf = () => {
    if (fileInputRef.current) fileInputRef.current.value = '';
    setPdf(null);
    setReview(null);
    setError(null);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setPdf(null);
    setReview(null);
    setError(null);
    setIsReadingFile(true);
    const result = await readPdfUpload(file);
    if (fileInputRef.current?.files?.[0] !== file) return;
    setIsReadingFile(false);
    if ('error' in result) {
      input.value = '';
      setError(result.error);
    } else {
      setPdf(result);
    }
  };

  const canAnalyze = !isLoading && !isReadingFile && Boolean(text.trim() || pdf);
  const analyze = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canAnalyze || requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setIsLoading(true);
    setError(null);
    setReview(null);
    const response = await fetchAiResult('extract-skills', { text: text.trim(), knownSkills, ...pdf }, 'profile', controller.signal);
    if (controller.signal.aborted) return;
    requestRef.current = null;
    setIsLoading(false);
    if ('error' in response) {
      setError(response.error);
    } else {
      const profile = response.result;
      setReview({ ...profile, skills: profile.skills.map((skill) => ({ ...skill, checked: true })) });
    }
  };

  const updateReviewSkill = (skillName: string, patch: Partial<ReviewedSkill>) => {
    setReview((previous) => previous && {
      ...previous,
      skills: previous.skills.map((skill) => skill.skillName === skillName ? { ...skill, ...patch } : skill),
    });
  };

  const suggestedRole = member.preferredRole.trim() ? undefined : review?.preferredRole;
  const suggestedHours = member.availableHoursPerDay === 0 ? review?.availableHoursPerDay : undefined;
  const selected = review?.skills.filter(({ checked }) => checked) ?? [];

  return (
    <div id={id} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
      <form className="space-y-2" onSubmit={analyze}>
        <label htmlFor={textId} className="block text-sm font-medium">Dán CV hoặc mô tả bản thân</label>
        <textarea
          id={textId}
          rows={4}
          maxLength={MAX_CV_TEXT_CHARS}
          value={text}
          readOnly={isLoading}
          aria-describedby={`${textId}-privacy`}
          onChange={(event) => {
            setText(event.target.value);
            setReview(null);
            setError(null);
          }}
          className="block w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        />
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            id={`${textId}-pdf`}
            type="file"
            accept="application/pdf,.pdf"
            aria-describedby={`${textId}-privacy`}
            className="peer sr-only"
            disabled={isLoading}
            onChange={handleFileChange}
          />
          <label
            htmlFor={`${textId}-pdf`}
            className="action-secondary cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600 peer-disabled:pointer-events-none peer-disabled:opacity-50 dark:peer-focus-visible:outline-blue-400"
          >
            Chọn CV PDF
          </label>
          <span role="status" className="wrap-anywhere text-xs text-slate-600 dark:text-slate-400">
            {isReadingFile ? 'Đang đọc tệp PDF...' : pdf?.fileName ?? 'Tối đa 3 MB'}
          </span>
          {pdf && <button type="button" className="action-secondary" disabled={isLoading} onClick={clearPdf}>Gỡ tệp</button>}
        </div>
        <p id={`${textId}-privacy`} className="text-xs text-slate-600 dark:text-slate-400">
          Chỉ dùng CV giả lập. Nội dung được gửi đến dịch vụ AI để phân tích.
        </p>
        <button type="submit" disabled={!canAnalyze} className="action-secondary">
          {isLoading ? 'Đang phân tích…' : 'Phân tích CV'}
        </button>
      </form>
      <AiFeedback
        status={isLoading ? 'Đang trích xuất kỹ năng từ CV.' : review ? 'Đã trích xuất kỹ năng. Hãy xem lại các đề xuất.' : ''}
        isLoading={isLoading}
        error={error}
        errorTitle="Không thể phân tích CV."
      />

      {review && (
        <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="text-sm font-medium">Kỹ năng đề xuất</p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Mức hiện tại được giữ nếu cao hơn đề xuất. Bạn có thể đổi mức trước khi áp dụng.
          </p>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {review.skills.map(({ skillName, level, checked, evidence }) => (
              <li key={skillName} className="space-y-1 py-2">
                <div className="flex items-start justify-between gap-2">
                  <label className="flex min-w-0 items-baseline gap-2 text-sm font-medium">
                    <input type="checkbox" checked={checked} onChange={(event) => updateReviewSkill(skillName, { checked: event.target.checked })} />
                    <span className="wrap-anywhere">{skillName}</span>
                  </label>
                  <select
                    value={level}
                    aria-label={`Mức đề xuất cho ${skillName}`}
                    onChange={(event) => updateReviewSkill(skillName, { level: Number(event.target.value), levelEdited: true })}
                    className="min-h-9 shrink-0 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    {[1, 2, 3, 4, 5].map((option) => <option key={option} value={option}>{option}/5</option>)}
                  </select>
                </div>
                <blockquote className="wrap-anywhere pl-5 text-xs text-slate-600 dark:text-slate-400">“{evidence}”</blockquote>
              </li>
            ))}
          </ul>
          {suggestedRole && <p className="wrap-anywhere text-sm">Vai trò được điền từ CV: {suggestedRole}</p>}
          {!!suggestedHours && <p className="text-sm">Giờ rảnh được điền từ CV: {suggestedHours} giờ/ngày</p>}
          <button
            type="button"
            className="action-primary"
            disabled={!selected.length && !suggestedRole && !suggestedHours}
            onClick={() => onApply({
              skills: selected.reduce((skills, { skillName, level, levelEdited }) => (
                mergeMemberSkill(skills, skillName, level, !levelEdited)
              ), member.skills),
              preferredRole: suggestedRole ?? member.preferredRole,
              availableHoursPerDay: suggestedHours ?? member.availableHoursPerDay,
            })}
          >
            Áp dụng
          </button>
        </div>
      )}
    </div>
  );
}
