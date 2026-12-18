import express from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import type { AiTrace, CompetitionAnalysis, TeamMember } from './src/types/teampilot.ts';
import {
  analyzeBriefWithGemini,
  analyzeSkillGapWithGemini,
  createAiTrace,
  extractSkillsWithGemini,
  generateExecutionPlanWithGemini,
  getConfiguredProviderNames,
  mapGeminiError,
} from './src/server/geminiService.ts';
import { hasPdfMarkers, MAX_PDF_BYTES, MAX_TEXT_CHARS } from './src/utils/briefUpload.ts';
import { isCompetitionAnalysis, isList, isRecord, isSkillGapEntry, isTeamMember, isText, isUniqueRows, MAX_CV_TEXT_CHARS } from './src/utils/teampilotValidation.ts';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "style-src-attr 'unsafe-inline'",
  "font-src 'self' https://fonts.gstatic.com",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

function hasPlanningInputs(body: unknown): body is Record<string, unknown> & {
  analysis: CompetitionAnalysis;
  members: TeamMember[];
} {
  return isRecord(body) && isCompetitionAnalysis(body.analysis) &&
    isUniqueRows(body.members, isTeamMember) && body.members.length > 0;
}

function sendGeminiError(res: express.Response, err: unknown, trace: AiTrace) {
  const { status, message, code } = mapGeminiError(err);
  res.status(status).json({ error: message, code, trace });
}

function parsePdfUpload(body: Record<string, unknown>, res: express.Response) {
  const pdfBase64 = typeof body.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
  const fileName = typeof body.fileName === 'string' ? body.fileName.slice(0, 180) : undefined;

  const cleanBase64 = pdfBase64.replace(/^data:application\/pdf;base64,/i, '');
  if (pdfBase64) {
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length === 0) {
      res.status(400).json({
        error: 'Tệp PDF rỗng hoặc không đọc được.',
        code: 'INVALID_PDF',
      });
      return null;
    }
    if (buffer.length > MAX_PDF_BYTES) {
      res.status(413).json({
        error: 'Kích thước tệp PDF vượt quá giới hạn 3 MB.',
        code: 'FILE_TOO_LARGE',
      });
      return null;
    }
    // Check the encoding and the PDF header and end marker.
    const canonicalBase64 = buffer.toString('base64');
    if (
      (cleanBase64 !== canonicalBase64 && cleanBase64 !== canonicalBase64.replace(/=+$/, '')) ||
      !hasPdfMarkers(buffer.subarray(0, 8), buffer.subarray(-1024))
    ) {
      res.status(400).json({
        error: 'Tệp tải lên không đúng định dạng PDF hợp lệ.',
        code: 'INVALID_PDF',
      });
      return null;
    }
  }

  return { pdfBase64: cleanBase64 || undefined, fileName };
}

export const analyzeBrief: express.RequestHandler = async (req, res) => {
  const trace = createAiTrace();
  try {
    const payload: unknown = req.body;
    const body = isRecord(payload) ? payload : {};

    const briefText = typeof body.briefText === 'string' ? body.briefText.trim() : '';
    if (briefText.length > MAX_TEXT_CHARS) {
      res.status(413).json({
        error: `Văn bản vượt quá giới hạn ${MAX_TEXT_CHARS.toLocaleString('vi-VN')} ký tự. Vui lòng rút gọn bớt phần phụ lục.`,
        code: 'TEXT_TOO_LARGE',
      });
      return;
    }

    const pdf = parsePdfUpload(body, res);
    if (!pdf) return;
    if (!briefText && !pdf.pdfBase64) {
      res.status(400).json({
        error: 'Vui lòng tải lên tệp PDF hoặc dán nội dung đề thi trước khi phân tích.',
        code: 'EMPTY_INPUT',
      });
      return;
    }

    const analysis = await analyzeBriefWithGemini({ briefText, ...pdf }, trace);
    res.json({ analysis, trace });
  } catch (err) {
    sendGeminiError(res, err, trace);
  }
};

export function createApp(isProd = process.env.NODE_ENV === 'production') {
  const app = express();
  app.disable('x-powered-by');
  // Cloud Run and Vercel forward the client IP. Local clients use the socket address.
  if (process.env.K_SERVICE || process.env.VERCEL) app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
    });
    if (isProd) res.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    next();
  });

  app.get('/api/health', (_req, res) => {
    const providers = getConfiguredProviderNames();
    res.set('Cache-Control', 'no-store').json({ ok: true, aiConfigured: providers.length > 0, providers });
  });

  // shortcut: per-instance on serverless, move to a shared store if abuse matters
  const requestLogByIp = new Map<string, number[]>();
  let nextRateLimitCleanup = 0;

  app.use('/api/ai', (req, res, next) => {
    const now = Date.now();
    if (now >= nextRateLimitCleanup) {
      for (const [ip, timestamps] of requestLogByIp) {
        if (now - timestamps[timestamps.length - 1] >= RATE_LIMIT_WINDOW_MS) requestLogByIp.delete(ip);
      }
      nextRateLimitCleanup = now + RATE_LIMIT_WINDOW_MS;
    }
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const timestamps = (requestLogByIp.get(ip) ?? []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
    if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
      const retryAfterSec = Math.ceil((RATE_LIMIT_WINDOW_MS - (now - timestamps[0])) / 1000);
      res.set('Retry-After', String(retryAfterSec)).status(429).json({
        error: `Bạn thao tác quá nhanh. Vui lòng đợi ${retryAfterSec} giây rồi thử lại.`,
        code: 'RATE_LIMITED',
      });
      return;
    }
    timestamps.push(now);
    requestLogByIp.set(ip, timestamps);
    next();
  });

  app.use('/api/ai', express.json({ limit: '4mb' }));
  app.post('/api/ai/analyze-brief', analyzeBrief);

  app.post('/api/ai/extract-skills', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const trace = createAiTrace();
    try {
      const body = isRecord(req.body) ? req.body : {};
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const pdf = parsePdfUpload(body, res);
      if (!pdf) return;
      if (!text && !pdf.pdfBase64) {
        res.status(400).json({ error: 'Vui lòng chọn CV PDF, dán CV hoặc mô tả bản thân.', code: 'EMPTY_INPUT' });
        return;
      }
      if (text.length > MAX_CV_TEXT_CHARS) {
        res.status(413).json({
          error: `CV hoặc mô tả bản thân vượt quá ${MAX_CV_TEXT_CHARS.toLocaleString('vi-VN')} ký tự. Vui lòng rút gọn nội dung.`,
          code: 'TEXT_TOO_LARGE',
        });
        return;
      }
      const knownSkills = body.knownSkills === undefined ? [] : body.knownSkills;
      // knownSkills is copied into the prompt, so bound it like the CV text.
      if (!isList(knownSkills, isText) || knownSkills.length > 60 || knownSkills.some((name) => name.length > 80)) {
        res.status(400).json({ error: 'Danh sách kỹ năng đã biết không hợp lệ.', code: 'INVALID_PAYLOAD' });
        return;
      }

      const profile = await extractSkillsWithGemini({
        text, knownSkills: knownSkills.map((name) => name.trim()), ...pdf,
      }, trace);
      res.json({ profile, trace });
    } catch (err) {
      sendGeminiError(res, err, trace);
    }
  });

  app.post('/api/ai/skill-gap', async (req, res) => {
    const trace = createAiTrace();
    try {
      const body: unknown = req.body;

      if (!hasPlanningInputs(body)) {
        res.status(400).json({
          error: 'Cần có dữ liệu phân tích đề và ít nhất 1 thành viên để đánh giá Skill Gap.',
          code: 'INVALID_PAYLOAD',
        });
        return;
      }

      const skillGaps = await analyzeSkillGapWithGemini(body.analysis, body.members, trace);
      res.json({ skillGaps, trace });
    } catch (err) {
      sendGeminiError(res, err, trace);
    }
  });

  app.post('/api/ai/execution-plan', async (req, res) => {
    const trace = createAiTrace();
    try {
      const body: unknown = req.body;

      if (!hasPlanningInputs(body) || !isList(body.skillGaps, isSkillGapEntry)) {
        res.status(400).json({
          error: 'Cần đủ phân tích đề, hồ sơ đội và bảng Skill Gap trước khi tạo kế hoạch.',
          code: 'INVALID_PAYLOAD',
        });
        return;
      }

      if (!body.members.some((member) => member.availableHoursPerDay > 0)) {
        res.status(400).json({
          error: 'Đội chưa có giờ rảnh. Hãy cập nhật hồ sơ trước khi tạo kế hoạch.',
          code: 'NO_TEAM_CAPACITY',
        });
        return;
      }

      const tasks = await generateExecutionPlanWithGemini(
        body.analysis,
        body.members,
        body.skillGaps,
        trace,
      );
      res.json({ tasks, trace });
    } catch (err) {
      sendGeminiError(res, err, trace);
    }
  });

  app.use('/api',
    (
      err: { type?: string; status?: number },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({
          error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép. Tệp PDF tối đa 3 MB. Hãy rút gọn văn bản nếu gửi kèm PDF.',
          code: 'PAYLOAD_TOO_LARGE',
        });
        return;
      }
      if (err?.type === 'entity.parse.failed') {
        res.status(400).json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON.', code: 'INVALID_JSON' });
        return;
      }
      if (err?.status === 415) {
        res.status(415).json({ error: 'Vui lòng gửi dữ liệu JSON dùng mã hóa UTF-8.', code: 'UNSUPPORTED_ENCODING' });
        return;
      }
      next(err);
    }
  );

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Không tìm thấy đường dẫn API.', code: 'API_NOT_FOUND' });
  });

  // On Vercel the Express function owns "/", while index.html lives on the CDN outside the function bundle.
  if (process.env.VERCEL) app.get('/', (_req, res) => res.redirect(307, '/index.html'));

  if (isProd && !process.env.VERCEL) {
    const publicDir = path.resolve(import.meta.dirname, 'public');
    const indexHtml = path.join(publicDir, 'index.html');
    app.use(express.static(publicDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(503).send('Ứng dụng chưa sẵn sàng. Vui lòng liên hệ người quản trị.');
      }
    });
  }
  return app;
}

const shouldListen = !process.env.VERCEL && process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename;
if (shouldListen) dotenv.config({ path: process.env.DOTENV_CONFIG_PATH });

const app = createApp();
export default app;

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Hustly TeamPilot server listening on http://0.0.0.0:${port}`);
  });
}

if (shouldListen) void startServer();
