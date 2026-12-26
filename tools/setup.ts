/** Cria o .env com segredos aleatórios, sem tocar num que já exista: npm run setup */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const target = new URL('.env', root);
if (existsSync(target)) console.log('.env já existe. Nada foi alterado.');
else {
  const secret = () => randomBytes(24).toString('hex');
  writeFileSync(target, readFileSync(new URL('.env.example', root), 'utf8').replace('troque-esta-senha', secret()).replace('troque-este-segredo', secret()));
  console.log('.env criado com senha do banco e segredo de sessão aleatórios.');
}
