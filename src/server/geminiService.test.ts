import test from 'node:test';
import assert from 'node:assert/strict';
import { callChatJson, mapGeminiError } from './geminiService.ts';

const ENV_KEYS = [
  'NINEROUTER_BASE_URL',
  'NINEROUTER_API_KEY',
  'NINEROUTER_MODEL',
  'OPEN_ROUTER_API_KEY',
  'OPEN_ROUTER_MODEL',
] as const;

async function withStubbedEnvAndFetch(
  envOverrides: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>>,
  fetchImpl: typeof fetch,
  fn: () => Promise<void>
): Promise<void> {
  const savedEnv: Record<string, string | undefined> = {};
  for (const key of ENV_KEYS) {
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
    for (const key of ENV_KEYS) {
      const value = savedEnv[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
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
      assert.equal(calls[0].body.model, 'ag/gemini-4-hydrogen-low');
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
        { role: 'system', content: 'system prompt' },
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
      const result = await callChatJson({
        system: 'system prompt',
        userText: 'user text',
        schema,
      });

      assert.equal(result, '{"name":"Hustly"}');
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
