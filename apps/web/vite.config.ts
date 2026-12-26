import { fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const src = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const server = process.env['SERVER_URL'] ?? 'http://localhost:3000';
const rawBase = process.env['VITE_BASE'] ?? '/';
const base = `${rawBase.startsWith('/') ? rawBase : `/${rawBase}`}`.replace(/\/*$/, '/');

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwind(),
    {
      name: 'public-base',
      transform(code, id) {
        if (base === '/' || !id.replace(/\\/g, '/').endsWith('/styles/main.css')) return;
        return code.replaceAll("url('/assets/", `url('${base}assets/`);
      },
    },
  ],
  resolve: {
    alias: {
      '@conspiracao/shared': src('../../packages/shared/src/index.ts'),
      '@conspiracao/game-engine': src('../../packages/game-engine/src/index.ts'),
    },
  },
  server: {
    port: Number(process.env['WEB_PORT'] ?? 5173),
    host: true,
    proxy: {
      '/socket.io': { target: server, ws: true },
      '/masel': { target: server },
    },
  },
  build: { assetsDir: 'build', chunkSizeWarningLimit: 1600 },
});
