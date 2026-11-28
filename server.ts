import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GEMINI_MODEL, PORT, isGeminiConfigured } from './server/config.ts';
import { apiRouter } from './server/routes/api.ts';

dotenv.config();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Strict CORS when external frontend origin is configured
  const allowedOrigins = new Set(
    [
      process.env.FRONTEND_ORIGIN,
      process.env.APP_URL,
      'http://localhost:3000',
      'http://localhost:5173',
    ].filter((v): v is string => Boolean(v))
  );

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '4mb' }));

  // Health endpoint
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'researchmate-api',
      geminiConfigured: isGeminiConfigured(),
      model: GEMINI_MODEL,
      timestamp: new Date().toISOString(),
    });
  });

  // Versioned API routes
  app.use('/api/v1', apiRouter);

  // Centralized API error handler (never leaks stack traces or keys)
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error.';
    if (message.includes('GEMINI_API_KEY')) {
      res.status(503).json({ detail: 'Gemini AI service key is not configured in server secrets.' });
      return;
    }
    if (message.includes('File too large')) {
      res.status(413).json({ detail: 'Uploaded PDF exceeds the 25 MB limit.' });
      return;
    }
    res.status(400).json({ detail: message });
  });

  // Vite dev middleware or production static serving
  const { default: http } = await import('node:http');
  const httpServer = http.createServer(app);

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ResearchMate server listening on http://0.0.0.0:${PORT}`);
    void (async () => {
      try {
        const { db } = await import('./server/db.ts');
        const { processDocumentPipeline } = await import('./server/services/pdfPipeline.ts');
        const retryDocs = db
          .prepare(
            `SELECT id FROM research_documents WHERE processing_status = 'failed' AND error_message LIKE 'Embedding count mismatch%'`
          )
          .all() as Array<{ id: string }>;
        for (const row of retryDocs) {
          await processDocumentPipeline(row.id);
        }
      } catch {
        // Non-fatal startup recovery
      }
    })();
  });
}

startServer().catch((err) => {
  console.error('Failed to start ResearchMate server:', err);
  process.exit(1);
});
