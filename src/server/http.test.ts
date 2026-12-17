import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Duplex } from 'node:stream';
import test, { type TestContext } from 'node:test';
import { createApp } from '../../server.ts';

function startTestApp() {
  const server = createServer(createApp(true));
  return (path: string, body?: string, forwardedFor = '192.0.2.1') => {
    // Exercise Node's HTTP parser and the Express stack without binding a port.
    const request = Buffer.from([
      `${body === undefined ? 'GET' : 'POST'} ${path} HTTP/1.1`,
      'Host: localhost', 'Connection: close', 'Content-Type: application/json',
      `Content-Length: ${Buffer.byteLength(body ?? '')}`, `X-Forwarded-For: ${forwardedFor}`,
      '', body ?? '',
    ].join('\r\n'));
    return new Promise<{ status: number; headers: Headers; json: () => Record<string, unknown> }>((resolve, reject) => {
      const chunks: Buffer[] = [];
      let sent = false;
      const socket = new Duplex({
        read() {
          if (sent) return;
          sent = true;
          this.push(request);
        },
        write(chunk: Buffer, _encoding, next) { chunks.push(chunk); next(); },
      });
      Object.defineProperty(socket, 'remoteAddress', { value: '127.0.0.1' });
      socket.on('error', reject);
      socket.on('finish', () => {
        socket.destroy();
        const raw = Buffer.concat(chunks).toString();
        const separator = raw.indexOf('\r\n\r\n');
        const [statusLine, ...headerLines] = raw.slice(0, separator).split('\r\n');
        const headers = new Headers();
        for (const line of headerLines) {
          const colon = line.indexOf(':');
          headers.append(line.slice(0, colon), line.slice(colon + 1).trim());
        }
        resolve({ status: Number(statusLine.split(' ')[1]), headers, json: () => JSON.parse(raw.slice(separator + 4)) });
      });
      server.emit('connection', socket);
    });
  };
}

test('AI routes share a rate limit and reject requests before parsing the body', async (t) => {
  const savedEnv = process.env;
  process.env = { ...savedEnv, K_SERVICE: '' };
  t.after(() => { process.env = savedEnv; });
  let now = 0;
  t.mock.method(Date, 'now', () => now);
  const request = startTestApp();
  const post = (route: string, body: string, requestNumber: number) => request(`/api/ai/${route}`, body, `192.0.2.${requestNumber}`);

  for (let index = 1; index <= 20; index++) {
    const route = index % 2 === 0 ? 'analyze-brief' : 'skill-gap';
    const response = await post(route, '{}', index);
    assert.equal(response.status, 400);
  }

  const limited = await post('execution-plan', '{', 21);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
  assert.deepEqual(limited.json(), {
    error: 'Bạn thao tác quá nhanh. Vui lòng đợi 60 giây rồi thử lại.', code: 'RATE_LIMITED',
  });
  assert.equal((await request('/api/health')).status, 200);

  now = 60_000;
  const afterWindow = await post('analyze-brief', '{}', 22);
  assert.equal(afterWindow.status, 400);
  assert.equal(afterWindow.json().code, 'EMPTY_INPUT');
});

test('health exposes provider names and production headers, and API misses return JSON', async (t) => {
  const savedEnv = process.env;
  process.env = { ...savedEnv, NINEROUTER_API_KEY: ' ', OPEN_ROUTER_API_KEY: '' };
  t.after(() => { process.env = savedEnv; });
  const request = startTestApp();
  const health = await request('/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.json(), { ok: true, aiConfigured: false, providers: [] });
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(health.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(health.headers.get('x-frame-options'), 'DENY');
  assert.match(health.headers.get('content-security-policy') ?? '', /script-src 'self'/);

  process.env.NINEROUTER_API_KEY = 'test-primary';
  process.env.OPEN_ROUTER_API_KEY = 'test-fallback';
  const configured = await request('/api/health');
  assert.deepEqual(configured.json(), { ok: true, aiConfigured: true, providers: ['9router', 'OpenRouter'] });

  const missing = await request('/api/missing');
  assert.equal(missing.status, 404);
  assert.equal(missing.json().code, 'API_NOT_FOUND');
});

test('invalid or oversized JSON gets actionable API errors', async () => {
  const request = startTestApp();
  const post = (body: string) => request('/api/ai/analyze-brief', body);

  const malformed = await post('{');
  assert.equal(malformed.status, 400);
  assert.equal(malformed.json().code, 'INVALID_JSON');

  const oversized = await post(JSON.stringify({ briefText: 'a'.repeat(15 * 1024 * 1024) }));
  assert.equal(oversized.status, 413);
  assert.equal(oversized.json().code, 'PAYLOAD_TOO_LARGE');
});
