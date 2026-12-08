#!/usr/bin/env node
// Genera src/data/supabase/database.types.ts a partir de las migraciones (sin red ni Docker).
// El formato es compatible con el tipo Database que espera @supabase/supabase-js.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withLocalDb, root } from './local-db.mjs';

const sql = `
select json_build_object(
  'columns', (select json_agg(json_build_object(
      't', c.table_name, 'c', c.column_name, 'type', c.data_type, 'udt', c.udt_name,
      'nullable', c.is_nullable = 'YES', 'hasDefault', c.column_default is not null,
      'generated', c.is_generated = 'ALWAYS') order by c.table_name, c.column_name)
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public'),
  'enums', (select json_object_agg(typname, labels) from (
      select t.typname, json_agg(e.enumlabel order by e.enumsortorder) as labels
      from pg_type t join pg_enum e on e.enumtypid = t.oid
      where t.typnamespace = 'public'::regnamespace group by t.typname order by t.typname) s)
)`;

const tsType = (col) => {
  if (col.type === 'USER-DEFINED') return `Database['public']['Enums']['${col.udt}']`;
  if (['uuid', 'text', 'date', 'timestamp with time zone', 'character varying'].includes(col.type)) return 'string';
  if (['integer', 'smallint', 'bigint', 'numeric', 'real', 'double precision'].includes(col.type)) return 'number';
  if (col.type === 'boolean') return 'boolean';
  if (col.type === 'jsonb' || col.type === 'json') return 'Json';
  if (col.type === 'ARRAY') return 'string[]';
  throw new Error(`Tipo no soportado: ${col.t}.${col.c} (${col.type})`);
};

const meta = await withLocalDb((db) => JSON.parse(db.query(sql)));
const tables = {};
for (const col of meta.columns) (tables[col.t] ??= []).push(col);

const lines = [
  '// Archivo generado por scripts/gen-db-types.mjs a partir de supabase/migrations. No editar a mano.',
  'export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];',
  '',
  'export type Database = {',
  '  public: {',
  '    Tables: {',
];
for (const [name, cols] of Object.entries(tables)) {
  const field = (col, mode) => {
    const base = tsType(col) + (col.nullable ? ' | null' : '');
    if (mode === 'Row') return `          ${col.c}: ${base};`;
    if (col.generated) return `          ${col.c}?: never;`;
    const optional = mode === 'Update' || col.nullable || col.hasDefault;
    return `          ${col.c}${optional ? '?' : ''}: ${base};`;
  };
  lines.push(`      ${name}: {`);
  for (const mode of ['Row', 'Insert', 'Update']) {
    lines.push(`        ${mode}: {`, ...cols.map((c) => field(c, mode)), '        };');
  }
  lines.push('        Relationships: [];', '      };');
}
lines.push('    };', '    Views: { [_ in never]: never };', '    Functions: { [_ in never]: never };', '    Enums: {');
for (const [name, labels] of Object.entries(meta.enums)) {
  lines.push(`      ${name}: ${labels.map((l) => `'${l}'`).join(' | ')};`);
}
lines.push('    };', '    CompositeTypes: { [_ in never]: never };', '  };', '};', '');
lines.push("export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];");
lines.push("export type TablesInsert<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Insert'];");
lines.push("export type TablesUpdate<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Update'];");
lines.push("export type Enums<T extends keyof Database['public']['Enums']> = Database['public']['Enums'][T];");
lines.push('');

const out = join(root, 'src', 'data', 'supabase', 'database.types.ts');
writeFileSync(out, lines.join('\n'));
console.log(`Tipos generados: ${Object.keys(tables).length} tablas, ${Object.keys(meta.enums).length} enums -> ${out}`);
