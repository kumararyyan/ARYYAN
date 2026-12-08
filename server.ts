import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { loadDatabase } from './server/db.ts';
import { createApiRouter } from './server/routes.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DIST_INDEX = path.resolve(process.cwd(), 'dist', 'index.html');
const IS_PROD =
  (process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start') &&
  fs.existsSync(DIST_INDEX);

async function startServer(): Promise<void> {
  // Initialize and seed database on startup
  loadDatabase();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  const apiRouter = createApiRouter();

  // Primary API mount
  app.use('/api', apiRouter);

  // Also allow direct REST calls to /auth/*, /attendance*, /reports*, etc. when not requesting HTML pages
  app.use((req: Request, res: Response, next: NextFunction) => {
    const wantsHtml = req.headers.accept?.includes('text/html') && req.method === 'GET';
    const isRestPath =
      req.path.startsWith('/auth/') ||
      req.path.startsWith('/attendance') ||
      req.path.startsWith('/reports') ||
      req.path.startsWith('/dashboard') ||
      req.path.startsWith('/students') ||
      req.path.startsWith('/teachers') ||
      req.path.startsWith('/classes') ||
      req.path.startsWith('/subjects');

    if (isRestPath && !wantsHtml) {
      apiRouter(req, res, next);
      return;
    }
    next();
  });

  // Return JSON 404 for unknown /api/* routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Centralized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Northbridge Attendance server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
