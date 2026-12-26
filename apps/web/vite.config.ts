import { fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const src = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const server = process.env['SERVER_URL'] ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwind()],
  resolve: {
    alias: {
      '@conspiracao/shared': src('../../packages/shared/src/index.ts'),
      '@conspiracao/game-engine': src('../../packages/game-engine/src/index.ts'),
    },
  },
  server: {
    port: Number(process.env['WEB_PORT'] ?? 5173),
    host: true,
    proxy: { '/socket.io': { target: server, ws: true } },
  },
  build: { assetsDir: 'build', chunkSizeWarningLimit: 1600 },
});
