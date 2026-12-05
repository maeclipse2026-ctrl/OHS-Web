import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import { config } from './server/config';
import { dbStore } from './server/db/store';
import { createExpressApp } from './server/index';
import { initSocket } from './server/socket';
import { startScheduledJobs } from './server/services/scheduler';

function escapeHtmlAttr(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function injectNewsOgMeta(html: string, newsId: string, baseUrl: string): Promise<string> {
  try {
    const [article, settings] = await Promise.all([dbStore.getNewsById(newsId), dbStore.getSettings()]);
    if (!article) return html;
    const title = article.title.ar || article.title.en || settings.schoolName.ar;
    const desc = (article.body.ar || article.body.en || '').slice(0, 160);
    const rawImg = article.imageUrl || settings.logoUrl;
    const ogImg = rawImg.startsWith('http') ? rawImg : `${baseUrl}${rawImg}`;
    return html
      .replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtmlAttr(title)} — ${escapeHtmlAttr(settings.schoolName.ar)}</title>`)
      .replace(/<meta\s+property="og:title"[^>]*>/i, `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`)
      .replace(/<meta\s+property="og:description"[^>]*>/i, `<meta property="og:description" content="${escapeHtmlAttr(desc)}" />`)
      .replace(/<meta\s+property="og:image"[^>]*>/i, `<meta property="og:image" content="${escapeHtmlAttr(ogImg)}" />`)
      .replace(/<meta\s+name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`)
      .replace(/<meta\s+name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${escapeHtmlAttr(desc)}" />`);
  } catch {
    return html;
  }
}

async function bootstrap() {
  await dbStore.connectDatabase();

  const app = createExpressApp();
  const httpServer = http.createServer(app);
  initSocket(httpServer);
  startScheduledJobs();

  const distDir = path.resolve(process.cwd(), 'dist');

  if (!config.isProd) {
    // Serve a clean, zero-WebSocket /@vite/client shim because HMR is disabled in preview
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      return res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) { return url; }
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    // Dev-only download routes for clean website & mobile app ZIP archives (never mounted in production)
    const devArchives: Record<string, string> = {
      '/download-project.zip': 'school-website-and-mobile-app.zip',
      '/download-website.zip': 'school-website.zip',
      '/download-mobile-app.zip': 'school-mobile-app.zip',
    };
    for (const [routePath, fileName] of Object.entries(devArchives)) {
      app.get(routePath, (_req, res) => {
        const zipPath = path.resolve(process.cwd(), fileName);
        if (!fs.existsSync(zipPath)) {
          return res.status(404).json({ error: 'Archive not found.' });
        }
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('Cache-Control', 'no-store');
        return res.sendFile(zipPath);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { maxAge: '7d' }));
    app.get('/news/:id', async (req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      const rawHtml = fs.readFileSync(indexPath, 'utf8');
      const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${config.port}`;
      const rendered = await injectNewsOgMeta(rawHtml, String(req.params.id), `${proto}://${host}`);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(rendered);
    });
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(config.port, '0.0.0.0', () => {
    console.log(
      `School Portal running at http://localhost:${config.port} (${config.nodeEnv}, TZ=${config.appTimezone})`
    );
  });
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
