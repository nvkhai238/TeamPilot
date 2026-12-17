import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  analyzeBriefWithGemini,
  analyzeSkillGapWithGemini,
  generateExecutionPlanWithGemini,
  getConfiguredProviderNames,
  mapGeminiError,
} from './src/server/geminiService.ts';
import { hasPdfMarkers, MAX_PDF_BYTES, MAX_TEXT_CHARS } from './src/utils/briefUpload.ts';
import type { CompetitionAnalysis, SkillGapEntry, TeamMember } from './src/types/teampilot.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

export const analyzeBrief: express.RequestHandler = async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      briefText?: unknown;
      pdfBase64?: unknown;
      fileName?: unknown;
    };

    const briefText = typeof body.briefText === 'string' ? body.briefText.trim() : '';
    const pdfBase64 = typeof body.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
    const fileName = typeof body.fileName === 'string' ? body.fileName.slice(0, 180) : undefined;

    if (!briefText && !pdfBase64) {
      res.status(400).json({
        error: 'Vui lòng tải lên tệp PDF hoặc dán nội dung đề thi trước khi phân tích.',
        code: 'EMPTY_INPUT',
      });
      return;
    }

    if (briefText.length > MAX_TEXT_CHARS) {
      res.status(413).json({
        error: `Văn bản vượt quá giới hạn ${MAX_TEXT_CHARS.toLocaleString('vi-VN')} ký tự. Vui lòng rút gọn bớt phần phụ lục.`,
        code: 'TEXT_TOO_LARGE',
      });
      return;
    }

    if (pdfBase64) {
      // Strip optional data URL prefix if sent
      const cleanBase64 = pdfBase64.replace(/^data:application\/pdf;base64,/i, '');
      const buffer = Buffer.from(cleanBase64, 'base64');

      if (buffer.length === 0) {
        res.status(400).json({
          error: 'Tệp PDF rỗng hoặc không đọc được.',
          code: 'INVALID_PDF',
        });
        return;
      }
      if (buffer.length > MAX_PDF_BYTES) {
        res.status(413).json({
          error: 'Kích thước tệp PDF vượt quá giới hạn 10 MB.',
          code: 'FILE_TOO_LARGE',
        });
        return;
      }
      // Check the encoding and the PDF header and end marker.
      if (
        buffer.toString('base64').replace(/=+$/, '') !== cleanBase64.replace(/=+$/, '') ||
        !hasPdfMarkers(buffer.subarray(0, 8), buffer.subarray(-1024))
      ) {
        res.status(400).json({
          error: 'Tệp tải lên không đúng định dạng PDF hợp lệ.',
          code: 'INVALID_PDF',
        });
        return;
      }

      const analysis = await analyzeBriefWithGemini({
        briefText,
        pdfBase64: cleanBase64,
        fileName,
      });
      res.json({ analysis });
      return;
    }

    const analysis = await analyzeBriefWithGemini({ briefText, fileName });
    res.json({ analysis });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
  }
};

export function createApp(isProd = process.env.NODE_ENV === 'production') {
  const app = express();
  app.disable('x-powered-by');
  // Cloud Run puts a proxy in front of the container. Direct local clients use the socket address.
  if (process.env.K_SERVICE) app.set('trust proxy', 1);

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

  // A 10 MiB PDF expands to about 13.34 MiB as base64.
  app.use('/api/ai', express.json({ limit: '15mb' }));
  app.post('/api/ai/analyze-brief', analyzeBrief);

  app.post('/api/ai/skill-gap', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        analysis?: CompetitionAnalysis;
        members?: TeamMember[];
      };

      if (!body.analysis || !Array.isArray(body.members) || body.members.length === 0) {
        res.status(400).json({
          error: 'Cần có dữ liệu phân tích đề và ít nhất 1 thành viên để đánh giá Skill Gap.',
          code: 'INVALID_PAYLOAD',
        });
        return;
      }

      const skillGaps = await analyzeSkillGapWithGemini(body.analysis, body.members);
      res.json({ skillGaps });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/ai/execution-plan', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        analysis?: CompetitionAnalysis;
        members?: TeamMember[];
        skillGaps?: SkillGapEntry[];
      };

      if (
        !body.analysis ||
        !Array.isArray(body.members) ||
        body.members.length === 0 ||
        !Array.isArray(body.skillGaps)
      ) {
        res.status(400).json({
          error: 'Cần đủ phân tích đề, hồ sơ đội và bảng Skill Gap trước khi tạo kế hoạch.',
          code: 'INVALID_PAYLOAD',
        });
        return;
      }

      const tasks = await generateExecutionPlanWithGemini(
        body.analysis,
        body.members,
        body.skillGaps
      );
      res.json({ tasks });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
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
          error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép (tối đa 10 MB cho tệp PDF).',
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

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(503).send('Ứng dụng chưa sẵn sàng. Vui lòng liên hệ người quản trị.');
      }
    });
  }
  return app;
}

async function startServer() {
  await import('dotenv/config');
  const isProd = process.env.NODE_ENV === 'production';
  const app = createApp(isProd);
  if (!isProd) {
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

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  void startServer();
}
