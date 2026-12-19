import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { Duplex } from 'node:stream';
import test from 'node:test';
import { createApp } from '../../server.ts';
import { DEMO_ANALYSIS, DEMO_TASKS, DEMO_TEAM_MEMBERS } from '../data/demoHackHustly.ts';
import { MAX_PDF_BYTES } from '../utils/briefUpload.ts';

function startTestApp() {
  const server = createServer(createApp(true));
  return (path: string, body?: string, forwardedFor = '192.0.2.1', contentType = 'application/json') => {
    // Exercise Node's HTTP parser and the Express stack without binding a port.
    const request = Buffer.from([
      `${body === undefined ? 'GET' : 'POST'} ${path} HTTP/1.1`,
      'Host: localhost', 'Connection: close', `Content-Type: ${contentType}`,
      `Content-Length: ${Buffer.byteLength(body ?? '')}`, `X-Forwarded-For: ${forwardedFor}`,
      '', body ?? '',
    ].join('\r\n'));
    return new Promise<{ status: number; headers: Headers; text: () => string; json: () => Record<string, unknown> }>((resolve, reject) => {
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
        const bodyText = raw.slice(separator + 4);
        resolve({ status: Number(statusLine.split(' ')[1]), headers, text: () => bodyText, json: () => JSON.parse(bodyText) });
      });
      server.emit('connection', socket);
    });
  };
}

test('AI routes share a rate limit and reject requests before parsing the body', async (t) => {
  const savedEnv = process.env;
  process.env = { ...savedEnv, K_SERVICE: '', VERCEL: '' };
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

  const limited = await post('extract-skills', '{', 21);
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
  process.env = { NODE_ENV: 'production' };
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
  process.env.GEMINI_API_KEY_1 = 'test-gemini-one';
  process.env.GEMINI_API_KEY_2 = 'test-gemini-two';
  process.env.GEMINI_API_KEY = 'test-gemini-plain';
  process.env.DEEPSEEK_API_KEY = 'test-deepseek';
  process.env.OPEN_ROUTER_API_KEY = 'test-fallback';
  process.env.GROQ_API_KEY = 'test-groq';
  const configured = await request('/api/health');
  assert.deepEqual(configured.json(), { ok: true, aiConfigured: true, providers: ['9router', 'Gemini x3', 'DeepSeek', 'OpenRouter', 'Groq'] });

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

  const oversized = await post(JSON.stringify({ briefText: 'a'.repeat(4 * 1024 * 1024) }));
  assert.equal(oversized.status, 413);
  assert.equal(oversized.json().code, 'PAYLOAD_TOO_LARGE');
});

test('a 3 MB PDF fits the JSON body limit and a larger PDF is rejected before calling AI', async (t) => {
  const savedEnv = process.env;
  process.env = { GEMINI_API_KEY: 'stub' };
  t.after(() => { process.env = savedEnv; });
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: JSON.stringify(DEMO_ANALYSIS) } }],
  }));
  const request = startTestApp();
  const pdf = Buffer.alloc(3_000_000, ' ');
  pdf.write('%PDF-1.7\n');
  pdf.write('%%EOF', pdf.length - 5);
  const post = (bytes: Buffer) => request('/api/ai/analyze-brief', JSON.stringify({
    pdfBase64: bytes.toString('base64'), fileName: 'brief.pdf', briefText: 'Ghi chú',
  }));

  assert.equal(MAX_PDF_BYTES, pdf.length);
  const analyzed = await post(pdf);
  assert.equal(analyzed.status, 200);
  const trace = analyzed.json().trace as Record<string, unknown>;
  assert.equal(trace?.finalProvider, 'Gemini');
  assert.deepEqual(trace.attempts, [{ attempt: 1, validation: 'passed' }]);
  const oversized = await post(Buffer.concat([pdf, Buffer.from('\n')]));
  assert.equal(oversized.status, 413);
  assert.equal(oversized.json().code, 'FILE_TOO_LARGE');
  assert.equal(fetch.mock.callCount(), 1);
});

test('invalid nested payloads are rejected before reaching an AI provider', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected provider request'); });
  const request = startTestApp();
  for (const [route, body] of [
    ['skill-gap', { analysis: {}, members: [null] }],
    ['skill-gap', { analysis: { requiredSkills: [], rubric: [] }, members: [{}] }],
    ['execution-plan', { analysis: DEMO_ANALYSIS, members: DEMO_TEAM_MEMBERS, skillGaps: [null] }],
  ] as const) {
    const result = await request(`/api/ai/${route}`, JSON.stringify(body));
    assert.equal(result.status, 400);
    assert.equal(result.json().code, 'INVALID_PAYLOAD');
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('CV extraction validates text, PDFs and known skills before calling AI', async (t) => {
  const savedEnv = process.env;
  process.env = { GEMINI_API_KEY: 'stub' };
  t.after(() => { process.env = savedEnv; });
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected provider request'); });
  const request = startTestApp();
  for (const [body, status, code] of [
    [{ text: ' \n ' }, 400, 'EMPTY_INPUT'],
    [{ text: 'a'.repeat(12001) }, 413, 'TEXT_TOO_LARGE'],
    [{ text: 'React', pdfBase64: Buffer.from('plain text').toString('base64') }, 400, 'INVALID_PDF'],
    [{ pdfBase64: Buffer.alloc(MAX_PDF_BYTES + 1).toString('base64') }, 413, 'FILE_TOO_LARGE'],
    [{ text: 'React', knownSkills: ['React', 1] }, 400, 'INVALID_PAYLOAD'],
    [{ text: 'React', knownSkills: Array.from({ length: 61 }, (_, i) => `Skill ${i}`) }, 400, 'INVALID_PAYLOAD'],
  ] as const) {
    const response = await request('/api/ai/extract-skills', JSON.stringify(body));
    assert.equal(response.status, status);
    assert.equal(response.json().code, code);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('CV extraction forwards a PDF with or without notes and retains evidence from the file', async (t) => {
  const savedEnv = process.env;
  process.env = { NINEROUTER_API_KEY: 'stub' };
  t.after(() => { process.env = savedEnv; });
  const profile = { skills: [{ skillName: 'React', level: 3, evidence: 'Làm ứng dụng React' }] };
  const pdfBase64 = Buffer.from('%PDF-1.7\n%%EOF\n').toString('base64');
  const dataUrl = `data:application/pdf;base64,${pdfBase64}`;
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: JSON.stringify(profile) } }],
  }));
  const request = startTestApp();
  for (const body of [{ pdfBase64: dataUrl }, { pdfBase64, text: 'Ghi chú' }]) {
    const response = await request('/api/ai/extract-skills', JSON.stringify({ ...body, fileName: 'cv.pdf' }));
    assert.equal(response.status, 200);
    assert.deepEqual(response.json().profile, profile);
    const init = fetch.mock.calls.at(-1)!.arguments[1];
    const [file, notes] = JSON.parse(String(init?.body)).messages[1].content;
    assert.deepEqual(file.file, { filename: 'cv.pdf', file_data: dataUrl });
    if (body.text) assert.match(notes.text, /Ghi chú/);
  }
  assert.equal(fetch.mock.callCount(), 2);
});

test('CV extraction drops invalid skills and merges normalized duplicates with their evidence', async (t) => {
  const savedEnv = process.env;
  process.env = { GEMINI_API_KEY: 'stub' };
  t.after(() => { process.env = savedEnv; });
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: JSON.stringify({
      name: ' An ', preferredRole: ' Lập trình viên ', availableHoursPerDay: 25,
      skills: [
        { skillName: 'react js', level: 1, evidence: 'Học React' },
        { skillName: ' REACT.JS ', level: 3, evidence: ' Làm ứng dụng React ' },
        { skillName: 'CSS', level: 2.5, evidence: 'CSS' },
        { skillName: 'HTML', level: '2', evidence: 'HTML' },
        { skillName: 'Node', level: 0, evidence: 'Node' },
        { skillName: 'SQL', level: 6, evidence: 'SQL' },
        { skillName: ' ', level: 2, evidence: 'CSS' },
        { skillName: 'Git', level: 2, evidence: 42 },
        { skillName: 'Docker', level: 2, evidence: 'Triển khai Docker' },
      ],
    }) } }],
  }));
  const response = await startTestApp()('/api/ai/extract-skills', JSON.stringify({
    text: '  An. Học React. Làm ứng dụng React. CSS HTML Node SQL Git.  ', knownSkills: ['React.js'],
  }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(response.json().profile, {
    name: 'An', preferredRole: 'Lập trình viên',
    skills: [{ skillName: 'React.js', level: 3, evidence: 'Làm ứng dụng React' }],
  });
  assert.equal((response.json().trace as { finalProvider: string }).finalProvider, 'Gemini');
  assert.equal(fetch.mock.callCount(), 1);
});

test('CV extraction caps the number of usable skills at 12', async (t) => {
  const savedEnv = process.env;
  process.env = { GEMINI_API_KEY: 'stub' };
  t.after(() => { process.env = savedEnv; });
  const skillNames = ['HTML', 'CSS', 'React', 'Git', 'Docker', 'SQL', 'Redis', 'Python', 'Go', 'Java', 'Rust', 'Ruby', 'Kotlin'];
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: JSON.stringify({
      skills: skillNames.map((skillName) => ({ skillName, level: 2, evidence: skillName })),
    }) } }],
  }));
  const text = skillNames.join(' ').padEnd(12000, '.') + '  ';
  const response = await startTestApp()('/api/ai/extract-skills', JSON.stringify({ text }));
  assert.equal(response.status, 200);
  const profile = response.json().profile as { skills: { skillName: string }[] };
  assert.deepEqual(profile.skills.map(({ skillName }) => skillName), skillNames.slice(0, 12));
});

test('CV extraction returns INVALID_AI_SCHEMA if no usable skills remain after retry', async (t) => {
  const savedEnv = process.env;
  process.env = { GEMINI_API_KEY: 'stub' };
  t.after(() => { process.env = savedEnv; });
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: '{"skills":[{"skillName":"CSS","level":9,"evidence":"Học CSS"}]}' } }],
  }));
  const response = await startTestApp()('/api/ai/extract-skills', JSON.stringify({ text: 'Học CSS' }));
  assert.equal(response.status, 502);
  assert.equal(response.json().code, 'INVALID_AI_SCHEMA');
  assert.equal(fetch.mock.callCount(), 2);
});

test('execution plan accepts the brief and team fields that the UI can edit', async (t) => {
  const savedEnv = process.env;
  process.env = { NINEROUTER_API_KEY: 'stub' };
  t.after(() => { process.env = savedEnv; });
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: JSON.stringify({ tasks: DEMO_TASKS }) } }],
  }));
  const response = await startTestApp()('/api/ai/execution-plan', JSON.stringify({
    analysis: { ...DEMO_ANALYSIS, competitionName: '', planningDays: 2.5, objectives: [''], objectiveSourceQuotes: [''] },
    members: DEMO_TEAM_MEMBERS.map((member) => ({ ...member, preferredRole: '' })),
    skillGaps: [],
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(response.json().tasks, DEMO_TASKS.map((task) => ({ ...task, status: 'todo', assignmentChangedManually: false })));
  assert.equal(fetch.mock.callCount(), 1);
});

test('a team with no hours gets a recoverable error before AI planning', async () => {
  const response = await startTestApp()('/api/ai/execution-plan', JSON.stringify({
    analysis: DEMO_ANALYSIS,
    members: DEMO_TEAM_MEMBERS.map((member) => ({ ...member, availableHoursPerDay: 0 })),
    skillGaps: [],
  }));
  assert.equal(response.status, 400);
  assert.equal(response.json().code, 'NO_TEAM_CAPACITY');
});

test('hosted platforms trust X-Forwarded-For per client IP and Vercel redirects root to /index.html', async (t) => {
  const savedEnv = process.env;
  process.env = { ...savedEnv, VERCEL: '1' };
  t.after(() => { process.env = savedEnv; });
  const request = startTestApp();

  // 25 requests from distinct forwarded IPs must not share a single rate-limit bucket on Vercel.
  for (let index = 1; index <= 25; index++) {
    const res = await request('/api/ai/analyze-brief', '{}', `203.0.113.${index}`);
    assert.equal(res.status, 400);
    assert.equal(res.json().code, 'EMPTY_INPUT');
  }

  const root = await request('/');
  assert.equal(root.status, 307);
  assert.equal(root.headers.get('location'), '/index.html');
});

test('brief text over 120,000 trimmed chars and knownSkills over 80 chars are rejected, and non-UTF8 charset gets 415', async () => {
  const request = startTestApp();

  const tooLongBrief = await request('/api/ai/analyze-brief', JSON.stringify({ briefText: 'x'.repeat(120_001) }));
  assert.equal(tooLongBrief.status, 413);
  assert.equal(tooLongBrief.json().code, 'TEXT_TOO_LARGE');

  const longKnownSkill = await request('/api/ai/extract-skills', JSON.stringify({
    text: 'Kỹ năng React',
    knownSkills: ['S'.repeat(81)],
  }));
  assert.equal(longKnownSkill.status, 400);
  assert.equal(longKnownSkill.json().code, 'INVALID_PAYLOAD');

  const wrongCharset = await request('/api/ai/analyze-brief', '{"briefText":"hi"}', '198.51.100.7', 'application/json; charset=iso-8859-1');
  assert.equal(wrongCharset.status, 415);
  assert.equal(wrongCharset.json().code, 'UNSUPPORTED_ENCODING');
});

test('skill-gap route returns 503 with trace when unconfigured, rejects duplicate member IDs, and succeeds with stubbed AI', async (t) => {
  const savedEnv = process.env;
  process.env = {};
  t.after(() => { process.env = savedEnv; });
  const request = startTestApp();

  const dupMembers = await request('/api/ai/skill-gap', JSON.stringify({
    analysis: DEMO_ANALYSIS,
    members: [DEMO_TEAM_MEMBERS[0], DEMO_TEAM_MEMBERS[0]],
  }));
  assert.equal(dupMembers.status, 400);
  assert.equal(dupMembers.json().code, 'INVALID_PAYLOAD');

  const unconfigured = await request('/api/ai/skill-gap', JSON.stringify({
    analysis: DEMO_ANALYSIS,
    members: DEMO_TEAM_MEMBERS,
  }));
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.json().code, 'AI_NOT_CONFIGURED');
  assert.ok(unconfigured.json().trace);

  process.env.GEMINI_API_KEY = 'stub';
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: JSON.stringify({
      gaps: DEMO_ANALYSIS.requiredSkills.map((skill) => ({
        skillId: skill.id,
        matchedMemberSkills: [skill.name],
        explanation: 'Giải thích hợp lệ',
        suggestedAction: 'Hành động hợp lệ',
      })),
    }) } }],
  }));

  const ok = await request('/api/ai/skill-gap', JSON.stringify({
    analysis: DEMO_ANALYSIS,
    members: DEMO_TEAM_MEMBERS,
  }));
  assert.equal(ok.status, 200);
  assert.equal((ok.json().skillGaps as unknown[]).length, DEMO_ANALYSIS.requiredSkills.length);
  assert.equal((ok.json().trace as { finalProvider: string }).finalProvider, 'Gemini');
});

test('production server serves built SPA index.html or 503 before build, always with CSP headers', async (t) => {
  const savedEnv = process.env;
  process.env = { NODE_ENV: 'production' };
  t.after(() => { process.env = savedEnv; });

  const publicDir = path.resolve(import.meta.dirname, '../../public');
  const indexHtml = path.join(publicDir, 'index.html');
  const hadPublicDir = fs.existsSync(publicDir);
  const previousHtml = fs.existsSync(indexHtml) ? fs.readFileSync(indexHtml, 'utf8') : null;
  t.after(() => {
    if (previousHtml !== null) {
      fs.mkdirSync(publicDir, { recursive: true });
      fs.writeFileSync(indexHtml, previousHtml);
    } else if (!hadPublicDir) {
      fs.rmSync(publicDir, { recursive: true, force: true });
    } else {
      fs.rmSync(indexHtml, { force: true });
    }
  });

  const request = startTestApp();

  fs.rmSync(indexHtml, { force: true });
  const unbuilt = await request('/kanban');
  assert.equal(unbuilt.status, 503);
  assert.match(unbuilt.headers.get('content-security-policy') ?? '', /default-src 'self'/);
  assert.match(unbuilt.text(), /Ứng dụng chưa sẵn sàng/);

  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(indexHtml, previousHtml ?? '<!doctype html><html lang="vi"><body><div id="root"></div></body></html>');

  for (const route of ['/', '/kanban']) {
    const res = await request(route);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-security-policy') ?? '', /default-src 'self'/);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.match(res.text(), /<!doctype html>/i);
  }
});
