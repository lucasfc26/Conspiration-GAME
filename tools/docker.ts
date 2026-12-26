/**
 * Monta as imagens e sobe o jogo: npm run docker [-- --https]
 * O BuildKit recusa pastas com acento no caminho (caso de "CONSPIRAÇÃO"). Quando isso acontece,
 * a montagem é feita a partir de uma cópia temporária só com o necessário; os contêineres continuam ligados a esta pasta.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
await import('./setup.ts');
const files = ['docker-compose.yml', ...(process.argv.includes('--https') ? ['docker-compose.https.yml'] : [])].flatMap((f) => ['-f', f]);
const docker = (cwd: string, ...args: string[]) => {
  const r = spawnSync('docker', ['compose', ...files, ...args], { cwd, stdio: 'inherit' });
  if (r.error) console.error('Não encontrei o Docker. Ele está instalado e em execução?');
  return r.status ?? 1;
};

let code: number;
if (/^[\x20-\x7e]+$/.test(root)) code = docker(root, 'build');
else {
  const copy = mkdtempSync(join(tmpdir(), 'conspiracao-'));
  try {
    const skip = new Set(['node_modules', 'dist', '.git', '.claude', 'docs', 'test']);
    for (const item of ['apps', 'packages', 'prisma', 'deploy', 'package.json', 'package-lock.json', 'tsconfig.base.json', 'Dockerfile', '.dockerignore', 'docker-compose.yml', 'docker-compose.https.yml', '.env']) {
      cpSync(join(root, item), join(copy, item), { recursive: true, filter: (from) => !skip.has(basename(from)) && !from.endsWith('.tsbuildinfo') });
    }
    code = docker(copy, 'build');
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}
if (code === 0) code = docker(root, 'up', '-d', '--no-build', '--remove-orphans');
process.exit(code);
