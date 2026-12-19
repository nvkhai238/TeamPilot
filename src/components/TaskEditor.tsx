import { useState, type FormEvent } from 'react';
import type { ExecutionTask, RubricCriterion } from '../types/teampilot.ts';
import { hasValidDependencies } from '../utils/teampilotLogic.ts';

interface TaskEditorProps {
  task: ExecutionTask;
  tasks: ExecutionTask[];
  rubric: RubricCriterion[];
  onSave: (tasks: ExecutionTask[]) => void;
}

const fieldStyle = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-950';

export function TaskEditor({ task, tasks, rubric, onSave }: TaskEditorProps) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');

  if (!editing) {
    return (
      <button type="button" className="action-secondary" onClick={() => setEditing(true)}>
        Sửa công việc
      </button>
    );
  }

  const close = () => {
    setEditing(false);
    setError('');
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? '').trim();
    const title = value('title');
    const milestone = value('milestone');
    const requiredSkillName = value('requiredSkillName');
    const acceptanceCriteria = value('acceptanceCriteria').split('\n').map((line) => line.trim()).filter(Boolean);
    const effortHours = Number(value('effortHours'));
    const requiredSkillLevel = Number(value('requiredSkillLevel'));
    if (!title || !milestone || !requiredSkillName || !acceptanceCriteria.length) {
      setError('Hãy điền tên, mốc hoàn thành, kỹ năng và ít nhất một tiêu chí nghiệm thu.');
      return;
    }
    if (!Number.isFinite(effortHours) || effortHours <= 0) {
      setError('Thời lượng phải lớn hơn 0 giờ.');
      return;
    }
    if (!Number.isInteger(requiredSkillLevel) || requiredSkillLevel < 1 || requiredSkillLevel > 5) {
      setError('Mức kỹ năng phải là số nguyên từ 1 đến 5.');
      return;
    }

    const criterion = rubric.find(({ id }) => id === data.get('rubric'));
    const updated = {
      ...task,
      title,
      description: value('description'),
      milestone,
      effortHours,
      requiredSkillName,
      requiredSkillLevel,
      acceptanceCriteria,
      dependencies: data.getAll('dependencies').map(String),
      linkedRubricId: criterion?.id ?? '',
      linkedRubricName: criterion?.name ?? 'Chung',
      linkedRubricWeight: criterion?.weight ?? 0,
    };
    const next = tasks.map((item) => item.id === task.id ? updated : item);
    if (!hasValidDependencies(next)) {
      setError('Các công việc đang phụ thuộc vòng hoặc thiếu việc tiên quyết. Hãy kiểm tra lại lựa chọn.');
      return;
    }
    onSave(next);
    close();
  };

  return (
    <form aria-label={`Sửa ${task.title}`} onSubmit={save}
      className="grid gap-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-950 sm:grid-cols-2">
      <label className="sm:col-span-2">Tên công việc
        <input name="title" required defaultValue={task.title} className={fieldStyle} />
      </label>
      <label className="sm:col-span-2">Mô tả
        <textarea name="description" defaultValue={task.description} className={fieldStyle} />
      </label>
      <label>Mốc hoàn thành
        <input name="milestone" required defaultValue={task.milestone} className={fieldStyle} />
      </label>
      <label>Thời lượng (giờ)
        <input type="number" step="any" min="0" name="effortHours" required defaultValue={task.effortHours} className={fieldStyle} />
      </label>
      <label>Kỹ năng cần có
        <input name="requiredSkillName" required defaultValue={task.requiredSkillName} className={fieldStyle} />
      </label>
      <label>Mức kỹ năng (1–5)
        <input type="number" min="1" max="5" step="1" name="requiredSkillLevel" required defaultValue={task.requiredSkillLevel} className={fieldStyle} />
      </label>
      <label className="sm:col-span-2">Tiêu chí chấm điểm
        <select name="rubric" defaultValue={task.linkedRubricId} className={fieldStyle}>
          <option value="">Chung</option>
          {rubric.map((criterion) => (
            <option key={criterion.id} value={criterion.id}>{criterion.name} ({criterion.weight}%)</option>
          ))}
        </select>
      </label>
      <label className="sm:col-span-2">Tiêu chí nghiệm thu (mỗi dòng một tiêu chí)
        <textarea name="acceptanceCriteria" required rows={3} defaultValue={task.acceptanceCriteria.join('\n')} className={fieldStyle} />
      </label>
      {tasks.length > 1 && (
        <fieldset className="min-w-0 space-y-2 sm:col-span-2">
          <legend>Công việc phải hoàn thành trước</legend>
          {tasks.filter((item) => item.id !== task.id).map((item) => (
            <label key={item.id} className="flex items-start gap-2">
              <input type="checkbox" name="dependencies" value={item.id}
                defaultChecked={task.dependencies.includes(item.id)} className="mt-1" />
              {item.title}
            </label>
          ))}
        </fieldset>
      )}
      {error && <p role="alert" className="text-red-700 dark:text-red-300 sm:col-span-2">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" className="action-primary">Lưu công việc</button>
        <button type="button" className="action-secondary" onClick={close}>Hủy</button>
      </div>
    </form>
  );
}
