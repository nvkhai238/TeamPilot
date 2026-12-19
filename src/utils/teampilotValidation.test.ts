import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEMO_ANALYSIS,
  DEMO_SKILL_GAPS,
  DEMO_SUBMISSION_CHECKLIST,
  DEMO_TASKS,
  DEMO_TEAM_MEMBERS,
} from '../data/demoHackHustly.ts';
import {
  isAiTrace,
  isCompetitionAnalysis,
  isExecutionTask,
  isExtractedSkill,
  isExtractedSkillProfile,
  isList,
  isNumberInRange,
  isRecord,
  isSkillGapEntry,
  isSubmissionItem,
  isTeamMember,
  isText,
  isUniqueRows,
  MAX_EXTRACTED_SKILLS,
  MAX_SKILL_EVIDENCE_CHARS,
} from './teampilotValidation.ts';

test('primitive and collection guards reject null, arrays, NaN, whitespace and duplicate IDs', () => {
  assert.equal(isRecord({ a: 1 }), true);
  assert.equal(isRecord(null), false);
  assert.equal(isRecord([]), false);
  assert.equal(isRecord('str'), false);

  assert.equal(isText('TeamPilot'), true);
  assert.equal(isText('   \n\t '), false);
  assert.equal(isText(123), false);

  assert.equal(isNumberInRange(0, 0, 24), true);
  assert.equal(isNumberInRange(24, 0, 24), true);
  assert.equal(isNumberInRange(-0.01, 0, 24), false);
  assert.equal(isNumberInRange(Number.NaN, 0, 24), false);
  assert.equal(isNumberInRange(Number.POSITIVE_INFINITY, 0, Infinity), false);

  assert.equal(isList(['a', 'b'], isText), true);
  assert.equal(isList(['a', ''], isText), false);
  assert.equal(isList('not-array', isText), false);

  const checkRow = (row: unknown): row is { id: string } => isRecord(row) && isText(row.id);
  assert.equal(isUniqueRows([{ id: '1' }, { id: '2' }], checkRow), true);
  assert.equal(isUniqueRows([{ id: '1' }, { id: '1' }], checkRow), false);
});

test('isAiTrace enforces provider-specific keyIndex, attempt limits and finalProvider consistency', () => {
  const baseTrace = {
    steps: [
      {
        provider: 'Gemini',
        model: 'gemini-3.8-flash',
        keyIndex: 2,
        status: 429,
        latencyMs: 45,
        jsonFallback: false,
        outcome: 'http_error',
      },
      {
        provider: 'OpenRouter',
        model: 'nemotron',
        status: 'timeout',
        latencyMs: 30000,
        jsonFallback: true,
        outcome: 'network_error',
      },
      {
        provider: 'Groq',
        model: 'gpt-oss-120b',
        status: 200,
        latencyMs: 210,
        jsonFallback: false,
        outcome: 'ok',
      },
    ],
    totalMs: 30255,
    finalProvider: 'Groq',
    finalModel: 'gpt-oss-120b',
    attempts: [
      { attempt: 1, validation: 'failed' },
      { attempt: 2, validation: 'passed' },
    ],
    usedFallback: true,
  };

  assert.equal(isAiTrace(baseTrace), true);
  assert.equal(isAiTrace({ ...baseTrace, finalProvider: null, finalModel: null }), true);

  // Mismatched finalProvider / finalModel
  assert.equal(isAiTrace({ ...baseTrace, finalProvider: null, finalModel: 'gpt-oss-120b' }), false);
  assert.equal(isAiTrace({ ...baseTrace, finalProvider: 'Groq', finalModel: null }), false);

  // Too many attempts (> 2)
  assert.equal(
    isAiTrace({
      ...baseTrace,
      attempts: [...baseTrace.attempts, { attempt: 2, validation: 'passed' }],
    }),
    false
  );

  // Gemini step must have positive integer keyIndex; non-Gemini must omit keyIndex
  assert.equal(
    isAiTrace({
      ...baseTrace,
      steps: [{ ...baseTrace.steps[0], keyIndex: undefined }],
    }),
    false
  );
  assert.equal(
    isAiTrace({
      ...baseTrace,
      steps: [{ ...baseTrace.steps[0], keyIndex: 0 }],
    }),
    false
  );
  assert.equal(
    isAiTrace({
      ...baseTrace,
      steps: [{ ...baseTrace.steps[2], keyIndex: 1 }],
    }),
    false
  );

  // Out-of-range HTTP status
  assert.equal(
    isAiTrace({
      ...baseTrace,
      steps: [{ ...baseTrace.steps[2], status: 99 }],
    }),
    false
  );
});

test('isTeamMember validates hours range 0..24, goal max 300 chars and integer skill levels 1..5', () => {
  const member = DEMO_TEAM_MEMBERS[0];
  assert.equal(isTeamMember(member), true);
  assert.equal(isTeamMember({ ...member, availableHoursPerDay: 0, goal: 'a'.repeat(300) }), true);
  assert.equal(isTeamMember({ ...member, availableHoursPerDay: 24 }), true);

  assert.equal(isTeamMember({ ...member, id: '  ' }), false);
  assert.equal(isTeamMember({ ...member, availableHoursPerDay: -1 }), false);
  assert.equal(isTeamMember({ ...member, availableHoursPerDay: 24.5 }), false);
  assert.equal(isTeamMember({ ...member, goal: 'a'.repeat(301) }), false);
  assert.equal(isTeamMember({ ...member, skills: [{ skillName: 'React', level: 0 }] }), false);
  assert.equal(isTeamMember({ ...member, skills: [{ skillName: 'React', level: 5.5 }] }), false);
});

test('isExtractedSkillProfile enforces evidence length <= 240 and 1..12 skills', () => {
  const validSkill = {
    skillName: 'React',
    level: 4,
    evidence: 'x'.repeat(MAX_SKILL_EVIDENCE_CHARS),
  };
  assert.equal(isExtractedSkill(validSkill), true);
  assert.equal(isExtractedSkill({ ...validSkill, evidence: 'x'.repeat(MAX_SKILL_EVIDENCE_CHARS + 1) }), false);
  assert.equal(isExtractedSkill({ ...validSkill, evidence: '   ' }), false);

  const maxSkills = Array.from({ length: MAX_EXTRACTED_SKILLS }, (_, i) => ({
    skillName: `Skill ${i}`,
    level: 3,
    evidence: 'Có kinh nghiệm thực tế',
  }));
  assert.equal(isExtractedSkillProfile({ skills: maxSkills }), true);
  assert.equal(isExtractedSkillProfile({ skills: [] }), false);
  assert.equal(
    isExtractedSkillProfile({
      skills: [...maxSkills, { skillName: 'Extra', level: 2, evidence: 'Bổ sung' }],
    }),
    false
  );
  assert.equal(isExtractedSkillProfile({ name: '   ', skills: [validSkill] }), false);
  assert.equal(isExtractedSkillProfile({ availableHoursPerDay: 25, skills: [validSkill] }), false);
});

test('domain entity guards accept demo fixtures and reject invalid statuses or negative metrics', () => {
  assert.equal(isCompetitionAnalysis(DEMO_ANALYSIS), true);
  assert.equal(isCompetitionAnalysis({ ...DEMO_ANALYSIS, dataSourceLabel: 'unknown' }), false);

  assert.ok(DEMO_SKILL_GAPS.every(isSkillGapEntry));
  assert.equal(isSkillGapEntry({ ...DEMO_SKILL_GAPS[0], status: 'Khác' }), false);
  assert.equal(isSkillGapEntry({ ...DEMO_SKILL_GAPS[0], rubricPointsAtRisk: -5 }), false);

  assert.ok(DEMO_TASKS.every(isExecutionTask));
  assert.equal(isExecutionTask({ ...DEMO_TASKS[0], status: 'blocked' }), false);
  assert.equal(isExecutionTask({ ...DEMO_TASKS[0], effortHours: 0 }), false);
  assert.equal(isExecutionTask({ ...DEMO_TASKS[0], acceptanceCriteria: [] }), false);

  assert.ok(DEMO_SUBMISSION_CHECKLIST.every(isSubmissionItem));
  assert.equal(isSubmissionItem({ ...DEMO_SUBMISSION_CHECKLIST[0], status: 'Verified-by-AI' }), false);
});
