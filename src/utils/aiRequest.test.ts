import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMO_ANALYSIS, DEMO_SKILL_GAPS, DEMO_TASKS } from '../data/demoHackHustly.ts';
import type { AiTrace, ExtractedSkillProfile } from '../types/teampilot.ts';
import { fetchAiResult } from './aiRequest.ts';

const VALID_TRACE: AiTrace = {
  steps: [
    {
      provider: 'Gemini',
      model: 'gemini-3.8-flash',
      keyIndex: 1,
      status: 200,
      latencyMs: 120,
      jsonFallback: false,
      outcome: 'ok',
    },
  ],
  totalMs: 125,
  finalProvider: 'Gemini',
  finalModel: 'gemini-3.8-flash',
  attempts: [{ attempt: 1, validation: 'passed' }],
  usedFallback: false,
};

test('fetchAiResult posts JSON and validates each AI action payload with its trace', async (t) => {
  const calls: Array<{ url: string; method?: string; contentType: string | null; body: unknown }> = [];
  const profile: ExtractedSkillProfile = {
    name: 'Khánh Linh',
    preferredRole: 'Video & Pitch',
    availableHoursPerDay: 5,
    skills: [{ skillName: 'Video Editing & Pitching', level: 4, evidence: 'Dựng 10 video sản phẩm' }],
  };

  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    calls.push({
      url,
      method: init?.method,
      contentType: headers.get('content-type'),
      body: JSON.parse(String(init?.body)),
    });

    if (url.endsWith('/analyze-brief')) return Response.json({ analysis: DEMO_ANALYSIS, trace: VALID_TRACE });
    if (url.endsWith('/skill-gap')) return Response.json({ skillGaps: DEMO_SKILL_GAPS, trace: VALID_TRACE });
    if (url.endsWith('/execution-plan')) return Response.json({ tasks: DEMO_TASKS, trace: VALID_TRACE });
    return Response.json({ profile, trace: { broken: true } });
  });

  const signal = new AbortController().signal;

  const briefRes = await fetchAiResult('analyze-brief', { briefText: 'Đề thi' }, 'analysis', signal);
  assert.ok('result' in briefRes);
  assert.equal(briefRes.result.competitionName, DEMO_ANALYSIS.competitionName);
  assert.deepEqual(briefRes.trace, VALID_TRACE);

  const gapRes = await fetchAiResult('skill-gap', { members: [] }, 'skillGaps', signal);
  assert.ok('result' in gapRes);
  assert.equal(gapRes.result.length, DEMO_SKILL_GAPS.length);

  const planRes = await fetchAiResult('execution-plan', { tasks: [] }, 'tasks', signal);
  assert.ok('result' in planRes);
  assert.equal(planRes.result.length, DEMO_TASKS.length);

  // Malformed trace is dropped cleanly without losing a valid result.
  const cvRes = await fetchAiResult('extract-skills', { text: 'CV' }, 'profile', signal);
  assert.ok('result' in cvRes);
  assert.deepEqual(cvRes.result, profile);
  assert.equal(cvRes.trace, undefined);

  assert.equal(calls.length, 4);
  assert.ok(calls.every((c) => c.method === 'POST' && c.contentType === 'application/json'));
});

test('fetchAiResult rejects HTTP 200 payloads that violate client schema guards', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      // Duplicate task IDs violate isUniqueRows(value, isExecutionTask)
      tasks: [DEMO_TASKS[0], DEMO_TASKS[0]],
      trace: VALID_TRACE,
    })
  );

  const res = await fetchAiResult('execution-plan', {}, 'tasks', new AbortController().signal);
  assert.ok('error' in res);
  assert.equal(res.error, 'Máy chủ không trả về kết quả AI hợp lệ. Vui lòng thử lại.');
  assert.deepEqual(res.trace, VALID_TRACE);
});

test('fetchAiResult surfaces server error messages and handles non-JSON 502 responses', async (t) => {
  let call = 0;
  const failedTrace: AiTrace = {
    ...VALID_TRACE,
    finalProvider: null,
    finalModel: null,
    attempts: [{ attempt: 1, validation: 'failed' }],
  };

  t.mock.method(globalThis, 'fetch', async () => {
    call++;
    if (call === 1) {
      return Response.json(
        { error: 'Chưa cấu hình khóa API phía máy chủ.', code: 'AI_NOT_CONFIGURED', trace: failedTrace },
        { status: 503 }
      );
    }
    return new Response('<html>502 Bad Gateway</html>', {
      status: 502,
      headers: { 'Content-Type': 'text/html' },
    });
  });

  const signal = new AbortController().signal;
  const apiErr = await fetchAiResult('analyze-brief', { briefText: 'test' }, 'analysis', signal);
  assert.ok('error' in apiErr);
  assert.equal(apiErr.error, 'Chưa cấu hình khóa API phía máy chủ.');
  assert.deepEqual(apiErr.trace, failedTrace);

  const htmlErr = await fetchAiResult('analyze-brief', { briefText: 'test' }, 'analysis', signal);
  assert.ok('error' in htmlErr);
  assert.equal(htmlErr.error, 'Máy chủ không trả về kết quả AI hợp lệ. Vui lòng thử lại.');
  assert.equal(htmlErr.trace, undefined);
});

test('fetchAiResult returns Vietnamese network error on fetch rejection or abort', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    throw new TypeError('Failed to fetch');
  });

  const networkRes = await fetchAiResult('skill-gap', {}, 'skillGaps', new AbortController().signal);
  assert.deepEqual(networkRes, { error: 'Không kết nối được với máy chủ. Vui lòng thử lại.' });

  const abortedController = new AbortController();
  abortedController.abort();
  const abortRes = await fetchAiResult('skill-gap', {}, 'skillGaps', abortedController.signal);
  assert.deepEqual(abortRes, { error: 'Không kết nối được với máy chủ. Vui lòng thử lại.' });
});
