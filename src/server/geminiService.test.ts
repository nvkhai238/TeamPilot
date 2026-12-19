import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response as ExpressResponse } from 'express';
import { analyzeBrief } from '../../server.ts';
import { DEMO_ANALYSIS, DEMO_BRIEF_TEXT, DEMO_SKILL_GAPS, DEMO_TASKS, DEMO_TEAM_MEMBERS } from '../data/demoHackHustly.ts';
import { MAX_PDF_BYTES } from '../utils/briefUpload.ts';
import type { AiTrace } from '../types/teampilot.ts';
import { analyzeBriefWithGemini, analyzeSkillGapWithGemini, callChatJson, generateExecutionPlanWithGemini, mapGeminiError } from './geminiService.ts';

const ENV_KEYS = [
  'VERCEL',
  'NINEROUTER_BASE_URL',
  'NINEROUTER_API_KEY',
  'NINEROUTER_MODEL',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'DEEPSEEK_BASE_URL',
  'DEEPSEEK_API_KEY',
  'DEEPSEEK_MODEL',
  'OPEN_ROUTER_API_KEY',
  'OPEN_ROUTER_MODEL',
  'GROQ_API_KEY',
  'GROQ_MODEL',
  'AI_TOTAL_BUDGET_MS',
] as const;

async function withStubbedEnvAndFetch(
  envOverrides: Record<string, string | undefined>,
  fetchImpl: typeof fetch,
  fn: () => Promise<void>
): Promise<void> {
  const savedEnv: Record<string, string | undefined> = {};
  const keys = new Set([
    ...ENV_KEYS,
    ...Object.keys(process.env).filter((key) => /^GEMINI_API_KEY_\d+$/.test(key)),
    ...Object.keys(envOverrides),
  ]);
  for (const key of keys) {
    savedEnv[key] = process.env[key];
    if (key in envOverrides) {
      const value = envOverrides[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    } else {
      delete process.env[key];
    }
  }

  const originalFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;

  try {
    await fn();
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of keys) {
      const value = savedEnv[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

function emptyTrace(): AiTrace {
  return { steps: [], totalMs: 0, finalProvider: null, finalModel: null, attempts: [], usedFallback: false };
}

test('callChatJson throws AI_API_KEY_MISSING when no provider keys are set', async () => {
  let called = false;
  await withStubbedEnvAndFetch(
    {},
    (async () => {
      called = true;
      return new Response('{}', { status: 200 });
    }) as typeof fetch,
    async () => {
      await assert.rejects(
        () =>
          callChatJson({
            system: 'sys',
            userText: 'hello',
            schema: { type: 'object' },
          }),
        (err: unknown) => {
          assert.ok(err instanceof Error);
          assert.equal(err.message, 'AI_API_KEY_MISSING');
          const mapped = mapGeminiError(err);
          assert.equal(mapped.status, 503);
          assert.equal(mapped.code, 'AI_NOT_CONFIGURED');
          return true;
        }
      );
      assert.equal(called, false);
    }
  );
});

test('callChatJson prefers 9router over OpenRouter and formats PDF content blocks', async () => {
  const calls: Array<{ url: string; auth: string | null; body: Record<string, unknown> }> = [];

  await withStubbedEnvAndFetch(
    {
      NINEROUTER_API_KEY: 'nr-key',
      OPEN_ROUTER_API_KEY: 'or-key',
    },
    (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(input),
        auth: headers.get('Authorization'),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch,
    async () => {
      const result = await callChatJson({
        system: 'system prompt',
        userText: 'analyze this',
        pdfBase64: 'JVBERi0xLjQ=',
        fileName: 'brief.pdf',
        schema: { type: 'object', properties: { ok: { type: 'boolean' } } },
      });

      assert.equal(result, '{"ok":true}');
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, 'http://localhost:20128/v1/chat/completions');
      assert.equal(calls[0].auth, 'Bearer nr-key');
      assert.equal(calls[0].body.model, 'teampilot-free');
      assert.equal(calls[0].body.reasoning_effort, 'low');
      assert.equal(calls[0].body.stream, false);
      assert.deepEqual(calls[0].body.response_format, {
        type: 'json_schema',
        json_schema: {
          name: 'result',
          schema: { type: 'object', properties: { ok: { type: 'boolean' } } },
          strict: false,
        },
      });
      assert.deepEqual(calls[0].body.messages, [
        {
          role: 'system',
          content:
            'system prompt\n\nReturn only valid JSON matching this JSON Schema exactly (same field names, all required fields):\n' +
            JSON.stringify({ type: 'object', properties: { ok: { type: 'boolean' } } }),
        },
        {
          role: 'user',
          content: [
            {
              type: 'file',
              file: {
                filename: 'brief.pdf',
                file_data: 'data:application/pdf;base64,JVBERi0xLjQ=',
              },
            },
            { type: 'text', text: 'analyze this' },
          ],
        },
      ]);
    }
  );
});

test('callChatJson skips 9router when key is empty and retries same provider on HTTP 400 with json_object', async () => {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const schema = { type: 'object', properties: { name: { type: 'string' } } };

  await withStubbedEnvAndFetch(
    {
      NINEROUTER_API_KEY: '   ',
      OPEN_ROUTER_API_KEY: 'or-key',
    },
    (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      if (calls.length === 1) {
        return new Response('json_schema unsupported', { status: 400 });
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '{"name":"Hustly"}' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch,
    async () => {
      const trace = emptyTrace();
      const result = await callChatJson({
        system: 'system prompt',
        userText: 'user text',
        schema,
      }, undefined, trace);

      assert.equal(result, '{"name":"Hustly"}');
      assert.deepEqual(trace.steps.map(({ status, jsonFallback, outcome }) => ({ status, jsonFallback, outcome })), [
        { status: 400, jsonFallback: false, outcome: 'http_error' },
        { status: 200, jsonFallback: true, outcome: 'ok' },
      ]);
      assert.equal(calls.length, 2);
      assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/chat/completions');
      assert.equal(calls[1].url, 'https://openrouter.ai/api/v1/chat/completions');
      assert.equal(calls[0].body.model, 'nvidia/nemotron-3-ultra-550b-a55b:free');
      assert.deepEqual(calls[1].body.response_format, { type: 'json_object' });
      const retryMessages = calls[1].body.messages as Array<{ role: string; content: string }>;
      assert.ok(retryMessages[0].content.startsWith('system prompt'));
      assert.ok(retryMessages[0].content.includes(JSON.stringify(schema)));
    }
  );
});

test('callChatJson falls back to OpenRouter when 9router fails and preserves last HTTP status on total failure', async () => {
  const urls: string[] = [];

  await withStubbedEnvAndFetch(
    {
      NINEROUTER_BASE_URL: 'http://127.0.0.1:20128/v1/',
      NINEROUTER_API_KEY: 'nr-key',
      NINEROUTER_MODEL: 'custom-nr-model',
      OPEN_ROUTER_API_KEY: 'or-key',
      OPEN_ROUTER_MODEL: 'custom-or-model',
    },
    (async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.startsWith('http://127.0.0.1:20128')) {
        return new Response(JSON.stringify({ choices: [{ message: { content: '   ' } }] }), {
          status: 200,
        });
      }
      return new Response('rate limited', { status: 429 });
    }) as typeof fetch,
    async () => {
      await assert.rejects(
        () =>
          callChatJson({
            system: 'sys',
            userText: 'hello',
            schema: { type: 'object' },
          }),
        (err: unknown) => {
          assert.ok(err instanceof Error);
          assert.ok(err.message.includes('429'));
          const mapped = mapGeminiError(err);
          assert.equal(mapped.status, 429);
          assert.equal(mapped.code, 'AI_QUOTA_EXCEEDED');
          return true;
        }
      );

      assert.deepEqual(urls, [
        'http://127.0.0.1:20128/v1/chat/completions',
        'https://openrouter.ai/api/v1/chat/completions',
      ]);
    }
  );
});

async function postBrief(body: unknown) {
  let status = 200;
  let payload: { analysis?: typeof DEMO_ANALYSIS; error?: string; code?: string; trace?: AiTrace } = {};
  const response = {
    status(code: number) {
      status = code;
      return this;
    },
    json(value: typeof payload) {
      payload = value;
    },
  };
  await analyzeBrief({ body } as Request, response as unknown as ExpressResponse, () => {});
  return { status, payload };
}

function modelReply(content: string) {
  return Response.json({ choices: [{ message: { content } }] });
}

const TEST_PDF = Buffer.from('%PDF-1.7\nstartxref\n0\n%%EOF\n').toString('base64');
const CHAT_REQUEST = { system: 'system prompt', userText: 'hello', schema: { type: 'object' } };

test('brief trace records Gemini quota and the OpenRouter answer without request content or keys', async (t) => {
  const geminiKey = 'private-test-gemini-key';
  const openRouterKey = 'private-test-openrouter-key';
  const briefText = 'Private test brief';
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  await withStubbedEnvAndFetch({
    GEMINI_API_KEY_1: geminiKey,
    OPEN_ROUTER_API_KEY: openRouterKey,
    OPEN_ROUTER_MODEL: 'stubbed-model',
  }, async (url) => {
    if (String(url).includes('generativelanguage.googleapis.com')) {
      now += 12;
      return new Response(geminiKey, { status: 429 });
    }
    now += 34;
    return modelReply(JSON.stringify(DEMO_ANALYSIS));
  }, async () => {
    const trace = emptyTrace();
    await analyzeBriefWithGemini({ briefText }, trace);
    assert.deepEqual(trace, {
      steps: [
        { provider: 'Gemini', model: 'gemini-3.8-flash', keyIndex: 1, status: 429, latencyMs: 12, jsonFallback: false, outcome: 'http_error' },
        { provider: 'OpenRouter', model: 'stubbed-model', status: 200, latencyMs: 34, jsonFallback: false, outcome: 'ok' },
      ],
      totalMs: 46,
      finalProvider: 'OpenRouter',
      finalModel: 'stubbed-model',
      attempts: [{ attempt: 1, validation: 'passed' }],
      usedFallback: true,
    });
    const serialized = JSON.stringify(trace);
    for (const privateValue of [geminiKey, openRouterKey, briefText]) {
      assert.ok(!serialized.includes(privateValue));
    }
  });
});

test('callChatJson falls through in provider order and rotates numerically sorted Gemini keys', async () => {
  const calls: Array<{ url: string; key: string; model: string }> = [];
  await withStubbedEnvAndFetch({
    NINEROUTER_API_KEY: 'nine',
    GEMINI_API_KEY_10: 'ten',
    GEMINI_API_KEY_1: ' ',
    GEMINI_API_KEY_2: 'two',
    GEMINI_API_KEY: 'plain',
    OPEN_ROUTER_API_KEY: 'open',
    GROQ_API_KEY: 'groq',
  }, async (url, init) => {
    const key = new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? '';
    calls.push({ url: String(url), key, model: JSON.parse(String(init?.body)).model });
    return key === 'groq' ? modelReply('{}') : new Response(null, { status: 503 });
  }, async () => {
    const gemini = (key: string) => ({
      url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key, model: 'gemini-3.8-flash',
    });
    const nine = { url: 'http://localhost:20128/v1/chat/completions', key: 'nine', model: 'teampilot-free' };
    const open = { url: 'https://openrouter.ai/api/v1/chat/completions', key: 'open', model: 'nvidia/nemotron-3-ultra-550b-a55b:free' };
    const groq = { url: 'https://api.groq.com/openai/v1/chat/completions', key: 'groq', model: 'openai/gpt-oss-120b' };
    assert.equal(await callChatJson(CHAT_REQUEST), '{}');
    assert.equal(await callChatJson(CHAT_REQUEST), '{}');
    assert.deepEqual(calls, [
      nine, gemini('two'), gemini('ten'), gemini('plain'), open, groq,
      nine, gemini('ten'), gemini('plain'), gemini('two'), open, groq,
    ]);
  });
});

test('callChatJson skips 9router on Vercel and skips Groq for PDFs', async () => {
  const calls: string[] = [];
  await withStubbedEnvAndFetch({
    VERCEL: '1', NINEROUTER_API_KEY: 'nine', GROQ_API_KEY: 'groq', GROQ_MODEL: 'custom-groq',
  }, async (_url, init) => {
    calls.push(JSON.parse(String(init?.body)).model);
    return modelReply('{}');
  }, async () => {
    await assert.rejects(callChatJson({ ...CHAT_REQUEST, pdfBase64: TEST_PDF }));
    assert.deepEqual(calls, []);
    assert.equal(await callChatJson(CHAT_REQUEST), '{}');
    assert.deepEqual(calls, ['custom-groq']);
  });
});

test('the brief budget stops HTTP 400 retries and provider fallback when exhausted', async (t) => {
  let now = 0;
  let calls = 0;
  t.mock.method(performance, 'now', () => now);
  await withStubbedEnvAndFetch({
    NINEROUTER_API_KEY: 'nine', GEMINI_API_KEY: 'gemini', GROQ_API_KEY: 'groq', AI_TOTAL_BUDGET_MS: '500',
  }, async () => {
    calls++;
    now += 500;
    return new Response(null, { status: 400 });
  }, async () => {
    const result = await postBrief({ briefText: 'Đề kiểm thử' });
    assert.equal(result.status, 502);
    assert.equal(result.payload.code, 'AI_UPSTREAM_ERROR');
    assert.equal(calls, 1);
  });
});

test('the structured-result retry shares the deadline and uses only its remaining time', async (t) => {
  let now = 0;
  const timeout = t.mock.method(AbortSignal, 'timeout');
  t.mock.method(performance, 'now', () => now);
  await withStubbedEnvAndFetch({
    NINEROUTER_API_KEY: 'nine', OPEN_ROUTER_API_KEY: 'open', AI_TOTAL_BUDGET_MS: '100000',
  }, async () => {
    if (now === 0) {
      now += 80_000;
      return modelReply('invalid JSON');
    }
    now += 20_000;
    return new Response(null, { status: 503 });
  }, async () => {
    const result = await postBrief({ briefText: 'Đề kiểm thử' });
    assert.equal(result.payload.code, 'AI_UPSTREAM_ERROR');
    assert.deepEqual(timeout.mock.calls.map(({ arguments: args }) => args[0]), [30_000, 20_000]);
  });
});

test('brief route forwards pasted text and PDF, and retries malformed model content once', async () => {
  const messages: unknown[] = [];
  await withStubbedEnvAndFetch({ NINEROUTER_API_KEY: 'stub' }, async (_url, init) => {
    messages.push(JSON.parse(String(init?.body)).messages[1].content);
    return messages.length === 1
      ? modelReply('invalid json')
      : modelReply('\u0060\u0060\u0060json\n' + JSON.stringify(DEMO_ANALYSIS) + '\n\u0060\u0060\u0060');
  }, async () => {
    const pasted = await postBrief({ briefText: 'Đề bài kiểm thử\n' + DEMO_BRIEF_TEXT });
    assert.equal(pasted.status, 200);
    assert.equal(pasted.payload.analysis?.dataSourceLabel, 'ai');
    assert.equal(pasted.payload.analysis?.conflicts[0].confirmed, false);
    assert.deepEqual(pasted.payload.analysis?.objectiveSourceQuotes, DEMO_ANALYSIS.objectiveSourceQuotes);
    assert.deepEqual(pasted.payload.analysis?.ruleSourceQuotes, DEMO_ANALYSIS.ruleSourceQuotes);
    assert.equal(pasted.payload.analysis?.deadlines[0].sourceQuote, DEMO_ANALYSIS.deadlines[0].sourceQuote);
    assert.deepEqual(pasted.payload.trace?.attempts, [
      { attempt: 1, validation: 'failed' }, { attempt: 2, validation: 'passed' },
    ]);
    assert.equal(messages.length, 2);
    assert.match(String(messages[0]), /Đề bài kiểm thử/);
    assert.equal(messages[0], messages[1]);

    assert.equal((await postBrief({ pdfBase64: TEST_PDF, fileName: 'booklet.pdf', briefText: 'Ghi chú' })).status, 200);
    const fileInput = messages[2] as Array<{ type: string; file?: { filename: string; file_data: string }; text?: string }>;
    assert.equal(fileInput[0].file?.filename, 'booklet.pdf');
    assert.equal(fileInput[0].file?.file_data, `data:application/pdf;base64,${TEST_PDF}`);
    assert.match(fileInput[1].text ?? '', /Ghi chú/);
  });
});

test('brief route rejects empty, invalid and oversized input before calling AI', async () => {
  let calls = 0;
  await withStubbedEnvAndFetch({ NINEROUTER_API_KEY: 'stub' }, async () => {
    calls++;
    return modelReply('{}');
  }, async () => {
    for (const [body, status, code] of [
      [{ briefText: '  ' }, 400, 'EMPTY_INPUT'],
      [{ pdfBase64: 'data:application/pdf;base64,' }, 400, 'INVALID_PDF'],
      [{ pdfBase64: '!' + TEST_PDF }, 400, 'INVALID_PDF'],
      [{ pdfBase64: TEST_PDF + '===' }, 400, 'INVALID_PDF'],
      [{ pdfBase64: Buffer.from('plain text').toString('base64') }, 400, 'INVALID_PDF'],
      [{ pdfBase64: Buffer.alloc(MAX_PDF_BYTES + 1).toString('base64') }, 413, 'FILE_TOO_LARGE'],
    ] as const) {
      const result = await postBrief(body);
      assert.equal(result.status, status);
      assert.equal(result.payload.code, code);
    }
    assert.equal(calls, 0);
  });
});

test('brief route distinguishes invalid AI JSON, quota and network errors without returning sample analysis', async () => {
  for (const [reply, status, code, expectedCalls, traceStatus] of [
    [() => Response.json({ choices: [] }), 502, 'INVALID_AI_SCHEMA', 2, 200],
    [() => modelReply(JSON.stringify({ ...DEMO_ANALYSIS, rubric: [null] })), 502, 'INVALID_AI_SCHEMA', 2, 200],
    [() => modelReply(JSON.stringify({ ...DEMO_ANALYSIS,
      objectives: [], rules: [], rubric: [], deliverables: [], deadlines: [], requiredSkills: [], conflicts: [],
      objectiveSourceQuotes: [], ruleSourceQuotes: [],
    })), 502, 'INVALID_AI_SCHEMA', 2, 200],
    [() => new Response('rate limited', { status: 429 }), 429, 'AI_QUOTA_EXCEEDED', 1, 429],
    [() => { throw new TypeError('fetch failed'); }, 502, 'AI_UPSTREAM_ERROR', 1, 'network_error'],
    [() => { throw new DOMException('request timed out', 'TimeoutError'); }, 502, 'AI_UPSTREAM_ERROR', 1, 'timeout'],
  ] as const) {
    let calls = 0;
    await withStubbedEnvAndFetch({ NINEROUTER_API_KEY: 'stub' }, async () => {
      calls++;
      return reply();
    }, async () => {
      const result = await postBrief({ briefText: 'Đề kiểm thử' });
      assert.equal(result.status, status);
      assert.equal(result.payload.code, code);
      assert.equal(result.payload.analysis, undefined);
      assert.equal(result.payload.trace?.steps.length, expectedCalls);
      assert.ok(result.payload.trace?.steps.every((step) => step.status === traceStatus));
      assert.equal(result.payload.trace?.finalProvider, null);
      assert.match(result.payload.error ?? '', /mẫu|demo/);
      assert.equal(calls, expectedCalls);
    });
  }
});

test('skill gap and plan retry inconsistent model output and retain valid explanations', async () => {
  const gaps = DEMO_SKILL_GAPS.map((gap) => ({
    skillId: gap.skillId,
    status: gap.status,
    explanation: gap.explanation,
    suggestedAction: gap.suggestedAction,
  }));
  let calls = 0;
  await withStubbedEnvAndFetch({ NINEROUTER_API_KEY: 'stub' }, async () => {
    calls++;
    return modelReply(JSON.stringify(calls <= 2
      ? { gaps: calls === 1 ? [null] : gaps }
      : { tasks: calls === 3 ? [{ ...DEMO_TASKS[0], assigneeId: 'missing' }] : DEMO_TASKS }));
  }, async () => {
    const matrix = await analyzeSkillGapWithGemini(DEMO_ANALYSIS, DEMO_TEAM_MEMBERS);
    assert.equal(matrix.length, gaps.length);
    assert.equal(matrix[0].bestTeamLevel, DEMO_SKILL_GAPS[0].bestTeamLevel);
    const tasks = await generateExecutionPlanWithGemini(DEMO_ANALYSIS, DEMO_TEAM_MEMBERS, matrix);
    assert.equal(tasks[0].status, 'todo');
    assert.deepEqual(tasks[0].assignmentReason, DEMO_TASKS[0].assignmentReason);
    assert.equal(calls, 4);
  });
});

test('skill gap analysis uses AI name mappings with profile levels and deterministic status', async () => {
  const requirement = { ...DEMO_ANALYSIS.requiredSkills[0], name: 'Phát triển Web & Tích hợp AI', requiredLevel: 3 };
  const analysis = { ...DEMO_ANALYSIS, requiredSkills: [requirement] };
  const members = [{ ...DEMO_TEAM_MEMBERS[0], skills: [{ skillName: 'Full-stack & Gemini AI', level: 4 }] }];
  const explanation = 'Kỹ năng Full-stack & Gemini AI đáp ứng yêu cầu.';
  await withStubbedEnvAndFetch({ NINEROUTER_API_KEY: 'stub' }, async () => modelReply(JSON.stringify({
    gaps: [{
      skillId: requirement.id,
      matchedMemberSkills: ['Full-stack & Gemini AI', 'Kỹ năng không tồn tại'],
      status: 'Thiếu',
      bestTeamLevel: 5,
      explanation,
      suggestedAction: 'Giao thành viên phụ trách phần tích hợp.',
    }],
  })), async () => {
    const [gap] = await analyzeSkillGapWithGemini(analysis, members);
    assert.equal(gap.holders[0].level, 4);
    assert.equal(gap.bestTeamLevel, 4);
    assert.equal(gap.status, 'Đủ');
    assert.equal(gap.explanation, explanation);
  });
});

test('skill-gap output must use known cover members and valid optional fields', async () => {
  const gaps = DEMO_SKILL_GAPS.map(({ skillId, status, explanation, suggestedAction }) => ({
    skillId, status, explanation, suggestedAction,
  }));
  for (const invalid of [{ coverMemberId: 'unknown' }, { coverNote: 42 }, { extraHoursNeeded: -1 }]) {
    let calls = 0;
    await withStubbedEnvAndFetch({ NINEROUTER_API_KEY: 'stub' }, async () => {
      calls++;
      return modelReply(JSON.stringify({ gaps: [{ ...gaps[0], ...invalid }, ...gaps.slice(1)] }));
    }, async () => {
      await assert.rejects(analyzeSkillGapWithGemini(DEMO_ANALYSIS, DEMO_TEAM_MEMBERS), /INVALID_AI_SCHEMA/);
      assert.equal(calls, 2);
    });
  }
});

test('brief route fills missing fields without overwriting or colliding with model IDs', async () => {
  const { deliverables, conflicts } = DEMO_ANALYSIS;
  let planningDays: number | undefined;
  await withStubbedEnvAndFetch({ NINEROUTER_API_KEY: 'stub' }, async () => modelReply(JSON.stringify({
    ...DEMO_ANALYSIS,
    deliverables: [
      { ...deliverables[0], id: undefined },
      { ...deliverables[1], id: 'deliv-1' },
      { ...deliverables[2], id: 'deliv-2' },
    ],
    conflicts: [{ ...conflicts[0], id: ' ' }],
    track: undefined,
    planningDays,
  })), async () => {
    const { status, payload } = await postBrief({ briefText: 'Đề bài kiểm thử' });
    assert.equal(status, 200);
    assert.deepEqual(payload.analysis?.deliverables.map(({ id }) => id), ['deliv-3', 'deliv-1', 'deliv-2']);
    assert.equal(payload.analysis?.conflicts[0].id, 'conflict-1');
    assert.equal(payload.analysis?.track, '');
    assert.equal(payload.analysis?.planningDays, 7);

    planningDays = 99;
    const clamped = await postBrief({ briefText: 'Đề bài kiểm thử' });
    assert.equal(clamped.status, 200);
    assert.equal(clamped.payload.analysis?.planningDays, 30);
  });
});

test('callChatJson sends PDFs to Gemini as image_url and to OpenRouter as file', async () => {
  const parts: Array<{ host: string; type: string }> = [];
  await withStubbedEnvAndFetch({ GEMINI_API_KEY_1: 'g1', OPEN_ROUTER_API_KEY: 'or' }, async (url, init) => {
    const content = JSON.parse(String(init?.body)).messages[1].content as Array<{ type: string }>;
    parts.push({ host: new URL(String(url)).host, type: content[0].type });
    return parts.length === 1 ? new Response('fail', { status: 500 }) : Response.json({ choices: [{ message: { content: '{"ok":true}' } }] });
  }, async () => {
    await callChatJson({ system: 's', userText: 'u', pdfBase64: 'JVBERi0xLjQ=', schema: { type: 'object' } });
  });
  assert.deepEqual(parts, [
    { host: 'generativelanguage.googleapis.com', type: 'image_url' },
    { host: 'openrouter.ai', type: 'file' },
  ]);
});

test('partial extraction works without rubric or skills and excludes unmatched pasted quotes', async () => {
  const draft = {
    ...DEMO_ANALYSIS, rubric: [], requiredSkills: [],
    objectives: ['Build a web app', 'Demo it'], objectiveSourceQuotes: ['Web app', 'Invented quote'],
    objectiveSourcePages: [1, null],
    deliverables: [{ ...DEMO_ANALYSIS.deliverables[0], sourcePage: 3 }],
  };
  await withStubbedEnvAndFetch({ GEMINI_API_KEY: 'stub' }, async () => modelReply(JSON.stringify(draft)), async () => {
    const result = await analyzeBriefWithGemini({ briefText: 'Web\napp' });
    assert.deepEqual(result.rubric, []);
    assert.deepEqual(result.requiredSkills, []);
    assert.deepEqual(result.objectiveSourceQuotes, ['Web app', '']);
    assert.equal(result.objectiveSourcePages, undefined);
    assert.equal(result.deliverables[0].sourcePage, undefined);
    assert.equal(result.deliverables[0].sourceQuote, '');
    assert.equal(result.conflicts[0].sourceA, 'Chưa xác minh');
    const pdf = await analyzeBriefWithGemini({ pdfBase64: TEST_PDF });
    assert.match(pdf.deliverables[0].sourceQuote ?? '', /^Cần đối chiếu PDF/);
    assert.deepEqual(pdf.objectiveSourcePages, [1, null]);
    assert.equal(pdf.deliverables[0].sourcePage, 3);
  });
});

test('a timeout skips redundant model keys when another provider is available', async () => {
  const trace = emptyTrace();
  await withStubbedEnvAndFetch({
    GEMINI_API_KEY_1: 'key1', GEMINI_API_KEY_2: 'key2', OPEN_ROUTER_API_KEY: 'other',
  }, async (url) => {
    if (String(url).includes('googleapis')) throw new DOMException('request timed out', 'TimeoutError');
    return modelReply(JSON.stringify(DEMO_ANALYSIS));
  }, async () => {
    await analyzeBriefWithGemini({ briefText: DEMO_BRIEF_TEXT }, trace);
    assert.deepEqual(trace.steps.map(({ provider }) => provider), ['Gemini', 'OpenRouter']);
    assert.equal(trace.finalProvider, 'OpenRouter');
  });
});

test('DeepSeek uses json_object directly, skips deepseek-chat for PDFs, and formats PDFs for deepseek-flash', async () => {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];

  await withStubbedEnvAndFetch(
    { DEEPSEEK_API_KEY: 'ds-key' },
    (async (url, init) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return modelReply('{"ok":true}');
    }) as typeof fetch,
    async () => {
      const trace = emptyTrace();
      const res = await callChatJson(CHAT_REQUEST, undefined, trace);
      assert.equal(res, '{"ok":true}');
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, 'https://api.deepseek.com/v1/chat/completions');
      assert.equal(calls[0].body.model, 'deepseek-chat');
      assert.deepEqual(calls[0].body.response_format, { type: 'json_object' });
      assert.equal('reasoning_effort' in calls[0].body, false);
      assert.equal(trace.steps[0]?.provider, 'DeepSeek');
      assert.equal(trace.steps[0]?.jsonFallback, false);

      // deepseek-chat is text-only, so PDF requests without a multimodal fallback fail cleanly
      await assert.rejects(callChatJson({ ...CHAT_REQUEST, pdfBase64: TEST_PDF }));
      assert.equal(calls.length, 1);
    }
  );

  await withStubbedEnvAndFetch(
    { DEEPSEEK_API_KEY: 'ds-key', DEEPSEEK_MODEL: 'deepseek-flash' },
    (async (url, init) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return modelReply('{"ok":true}');
    }) as typeof fetch,
    async () => {
      await callChatJson({ ...CHAT_REQUEST, pdfBase64: TEST_PDF, fileName: 'brief.pdf' });
      const last = calls.at(-1)!;
      assert.equal(last.body.model, 'deepseek-flash');
      assert.equal(last.body.reasoning_effort, 'low');
      const messages = last.body.messages as Array<{ content: unknown }>;
      assert.deepEqual(messages[1].content, [
        { type: 'file', file_data: `data:application/pdf;base64,${TEST_PDF}`, filename: 'brief.pdf' },
        { type: 'text', text: 'hello' },
      ]);
    }
  );
});
