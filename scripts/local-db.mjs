// PostgreSQL local desechable con la simulación de Supabase y todas las migraciones.
// Lo usan las pruebas de RLS y la generación de tipos. Requiere PostgreSQL 16+.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, existsSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function findBin(name) {
  const candidates = [process.env.PG_BIN, '/usr/lib/postgresql/17/bin', '/usr/lib/postgresql/16/bin', '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'];
  for (const dir of candidates) {
    if (dir && existsSync(join(dir, name))) return join(dir, name);
  }
  throw new Error(`No se encontró ${name}. Instala PostgreSQL 16+ o define PG_BIN.`);
}

/** Ejecuta fn(db) con una base recién creada y migrada; siempre la destruye al terminar. */
export async function withLocalDb(fn) {
  const initdb = findBin('initdb');
  const pgCtl = findBin('pg_ctl');
  const psqlBin = findBin('psql');
  // PostgreSQL no arranca como root: en contenedores se usa el usuario del sistema "postgres".
  const asRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  const server = (bin, args) =>
    asRoot
      ? execFileSync('runuser', ['-u', 'postgres', '--', bin, ...args], { stdio: 'ignore' })
      : execFileSync(bin, args, { stdio: 'ignore' });

  const dir = mkdtempSync(join(tmpdir(), 'itrec-db-'));
  if (asRoot) chmodSync(dir, 0o777);
  const data = join(dir, 'data');
  const port = String(54000 + Math.floor(Math.random() * 900));
  let started = false;

  const base = ['-h', dir, '-p', port, '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'];
  const db = {
    runFile: (file) => execFileSync(psqlBin, [...base, '-f', file], { stdio: ['ignore', 'inherit', 'inherit'] }),
    query: (sql) => execFileSync(psqlBin, [...base, '-At', '-c', sql], { encoding: 'utf8' }),
  };

  try {
    server(initdb, ['-D', data, '-U', 'postgres', '--auth=trust', '-E', 'UTF8']);
    server(pgCtl, ['-D', data, '-o', `-p ${port} -k ${dir} -c listen_addresses=''`, '-w', 'start']);
    started = true;
    db.runFile(join(root, 'supabase', 'tests', 'supabase-shim.sql'));
    const migrations = readdirSync(join(root, 'supabase', 'migrations')).filter((f) => f.endsWith('.sql')).sort();
    for (const m of migrations) db.runFile(join(root, 'supabase', 'migrations', m));
    return await fn(db);
  } finally {
    if (started) server(pgCtl, ['-D', data, '-m', 'immediate', 'stop']);
    rmSync(dir, { recursive: true, force: true });
  }
}
