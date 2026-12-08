-- ITREC Smart Install · FASE 12 · Condiciones comerciales y validez por defecto
-- Solo añade columnas opcionales al perfil: no cambia ni borra datos existentes.
-- La política profiles_update existente ya permite al usuario editar su propio perfil.

alter table public.profiles
  add column if not exists default_terms text,
  add column if not exists default_validity_days integer check (default_validity_days between 1 and 365);

comment on column public.profiles.default_terms is 'Condiciones comerciales que se copian en cada presupuesto nuevo (editables en él).';
comment on column public.profiles.default_validity_days is 'Días de validez desde la emisión si el presupuesto no tiene fecha de validez.';
