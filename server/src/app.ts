import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { SolvaDb } from './db/index.js';
import {
  AppHttpError,
  csrfOriginCheck,
  globalApiRateLimit,
  jsonError,
  securityHeaders,
} from './middleware/security.js';
import { createAiRoutes } from './routes/ai.js';
import { createAnalyticsRoutes } from './routes/analytics.js';
import { createAuthRoutes } from './routes/auth.js';
import { createBillingRoutes } from './routes/billing.js';
import { createDataRoutes } from './routes/data.js';
import { createFocusRoutes } from './routes/focus.js';
import { createHealthRoutes } from './routes/health.js';
import { createProjectRoutes } from './routes/projects.js';
import { createSearchRoutes } from './routes/search.js';
import { createTagRoutes } from './routes/tags.js';
import { createTaskRoutes } from './routes/tasks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(db: SolvaDb) {
  const app = new Hono();

  app.use('*', securityHeaders);

  app.onError((err, c) => {
    if (err instanceof AppHttpError) {
      return jsonError(c, err.status, err.code, err.message, err.details);
    }
    console.error('[solva-server] Unhandled error:', err);
    return jsonError(
      c,
      500,
      'UNKNOWN_ERROR',
      'Hệ thống đang gặp sự cố tạm thời. Vui lòng thử lại sau ít phút.',
    );
  });

  const api = new Hono();
  const globalBodyLimit = bodyLimit({
    maxSize: 100 * 1024,
    onError: (c) =>
      jsonError(
        c,
        413,
        'VALIDATION_ERROR',
        'Nội dung gửi lên quá lớn (tối đa 100KB). Vui lòng rút gọn và thử lại.',
      ),
  });
  api.use('*', async (c, next) => {
    if (
      c.req.method === 'POST' &&
      (c.req.path === '/api/v1/data/import' || c.req.path === '/data/import')
    ) {
      await next();
      return;
    }
    return globalBodyLimit(c, next);
  });
  api.use('*', globalApiRateLimit);
  api.use('*', csrfOriginCheck);
  api.route('/', createHealthRoutes(db));
  api.route('/', createAuthRoutes(db));
  api.route('/', createProjectRoutes(db));
  api.route('/', createTagRoutes(db));
  api.route('/', createTaskRoutes(db));
  api.route('/', createSearchRoutes(db));
  api.route('/', createBillingRoutes(db));
  api.route('/', createFocusRoutes(db));
  api.route('/', createAnalyticsRoutes(db));
  api.route('/', createAiRoutes(db));
  api.route('/', createDataRoutes(db));

  app.route('/api/v1', api);

  const clientDistDir = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistDir)) {
    app.use('/sw.js', async (c, next) => {
      await next();
      c.header('Cache-Control', 'no-cache');
    });
    app.use('/manifest.webmanifest', async (c, next) => {
      await next();
      c.header('Cache-Control', 'no-cache');
    });
    app.use('/*', serveStatic({ root: clientDistDir }));
    app.get('*', async (c) => {
      if (c.req.path.startsWith('/api/')) {
        return jsonError(c, 404, 'NOT_FOUND', 'Đường dẫn yêu cầu không tồn tại.');
      }
      const html = await fs.promises.readFile(path.join(clientDistDir, 'index.html'), 'utf8');
      return c.html(html);
    });
  }

  return app;
}
