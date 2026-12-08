#!/usr/bin/env node
// Falla si encuentra claves secretas en archivos versionados o en el build del cliente.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const patterns = [
  { name: 'Clave service_role de Supabase (JWT)', re: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*c2VydmljZV9yb2xl[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+/ },
  { name: 'Clave secreta de Supabase', re: /sb_secret_[A-Za-z0-9_-]{10,}/ },
  { name: 'Clave de API de Anthropic', re: /sk-ant-[A-Za-z0-9_-]{10,}/ },
  { name: 'Clave de API de OpenAI', re: /sk-(proj-)?[A-Za-z0-9]{20,}/ },
  { name: 'Clave privada', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

let files;
try {
  files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
} catch {
  files = [];
}
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
if (existsSync('dist')) files.push(...walk('dist'));

const findings = [];
for (const file of files) {
  if (file.endsWith('check-secrets.mjs') || /\.(png|jpg|jpeg|webp|ico)$/.test(file) || !existsSync(file)) continue;
  const text = readFileSync(file, 'utf8');
  for (const { name, re } of patterns) if (re.test(text)) findings.push(`${file}: ${name}`);
}

if (findings.length) {
  console.error('Se han encontrado posibles secretos:\n' + findings.join('\n'));
  process.exit(1);
}
console.log(`Sin secretos en ${files.length} archivos.`);
