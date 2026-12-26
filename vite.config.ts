import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { serveRoute } from './server/vercel-adapter.mjs';

export default defineConfig(({ mode }) => {
  // Only public Supabase configuration can be returned to the frontend.
  const env = loadEnv(mode, process.cwd(), 'SUPABASE_');
  return {
    plugins: [react(), tailwindcss(), {
      name: 'local-public-config',
      configureServer(server) {
        server.middlewares.use('/api/config', async (req, res) => {
          const response = await serveRoute(new Request('http://localhost/api/config', {method:req.method || 'GET'}), '/api/config', env);
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(await response.text());
        });
      },
    }],
    build: { outDir: 'client-dist', assetsInlineLimit: 10000, rollupOptions: { input: { home: resolve(process.cwd(), 'index.html'), app: resolve(process.cwd(), 'app.html') } } },
    server: { host: '0.0.0.0' },
  };
});
