import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { onRequestGet as handleGithubPr } from './functions/api/github/pr';
import { onRequestGet as handleHealth } from './functions/api/health';

function attachApiRoutes(
  middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void },
): void {
  middlewares.use((req, res, next) => {
    const rawUrl = req.url ?? '';
    if (req.method !== 'GET' || (!rawUrl.startsWith('/api/github/pr') && !rawUrl.startsWith('/api/health') && rawUrl !== '/health')) {
      next();
      return;
    }

    const host = req.headers.host ?? 'localhost:5173';
    const fullUrl = `http://${host}${rawUrl}`;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === 'string') headers.set(k, v);
      else if (Array.isArray(v)) headers.set(k, v.join(', '));
    }
    const webReq = new Request(fullUrl, { method: 'GET', headers });
    const ctx = {
      request: webReq,
      env: {
        GITHUB_READONLY_TOKEN: process.env.GITHUB_READONLY_TOKEN,
        CF_PAGES_COMMIT_SHA: process.env.CF_PAGES_COMMIT_SHA ?? 'local-dev',
      },
    };

    const handler = rawUrl.startsWith('/api/github/pr') ? handleGithubPr : handleHealth;
    handler(ctx)
      .then(async (webRes) => {
        res.statusCode = webRes.status;
        webRes.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        const buf = Buffer.from(await webRes.arrayBuffer());
        res.end(buf);
      })
      .catch((err) => {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'INTERNAL_ERROR', message: String(err) }));
      });
  });
}

function localApiProxyPlugin(): Plugin {
  return {
    name: 'fluorodiff-local-api',
    configureServer(server) {
      attachApiRoutes(server.middlewares);
    },
    configurePreviewServer(server) {
      attachApiRoutes(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiProxyPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify('1.0.0'),
    __COMMIT_SHA__: JSON.stringify(process.env.CF_PAGES_COMMIT_SHA ?? 'local-dev'),
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          fixtures: ['@fluorodiff/fixtures'],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
