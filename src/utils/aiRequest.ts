import type { AiTrace, CompetitionAnalysis, ExecutionTask, ExtractedSkillProfile, SkillGapEntry } from '../types/teampilot.ts';
import { isAiTrace, isCompetitionAnalysis, isExecutionTask, isExtractedSkillProfile, isList, isRecord, isSkillGapEntry, isUniqueRows } from './teampilotValidation.ts';

export type AiAction = 'analyze-brief' | 'skill-gap' | 'execution-plan' | 'extract-skills';

export interface AiResults {
  analysis: CompetitionAnalysis;
  skillGaps: SkillGapEntry[];
  tasks: ExecutionTask[];
  profile: ExtractedSkillProfile;
}

const aiResultChecks: { [Key in keyof AiResults]: (value: unknown) => value is AiResults[Key] } = {
  analysis: isCompetitionAnalysis,
  skillGaps: (value): value is SkillGapEntry[] => isList(value, isSkillGapEntry),
  tasks: (value): value is ExecutionTask[] => isUniqueRows(value, isExecutionTask),
  profile: isExtractedSkillProfile,
};

export async function fetchAiResult<Key extends keyof AiResults>(
  action: AiAction, body: object, key: Key, signal: AbortSignal,
): Promise<({ result: AiResults[Key] } | { error: string }) & { trace?: AiTrace }> {
  try {
    const response = await fetch(`/api/ai/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    const json: unknown = await response.json().catch(() => null);
    const payload = isRecord(json) ? json : {};
    const trace = isAiTrace(payload.trace) ? payload.trace : undefined;
    const result = payload[key];
    if (!response.ok || !aiResultChecks[key](result)) {
      return {
        error: typeof payload.error === 'string' ? payload.error : 'Máy chủ không trả về kết quả AI hợp lệ. Vui lòng thử lại.',
        trace,
      };
    }
    return { result, trace };
  } catch {
    return { error: 'Không kết nối được với máy chủ. Vui lòng thử lại.' };
  }
}
