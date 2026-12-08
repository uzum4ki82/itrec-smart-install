#!/usr/bin/env node
// Pruebas de aislamiento entre usuarios sobre una base local desechable.
import { join } from 'node:path';
import { withLocalDb, root } from '../../scripts/local-db.mjs';

try {
  await withLocalDb((db) => db.runFile(join(root, 'supabase', 'tests', 'rls.test.sql')));
} catch (err) {
  console.error('Las pruebas de RLS han fallado.');
  if (!(err && typeof err === 'object' && 'status' in err)) console.error(err);
  process.exitCode = 1;
}
