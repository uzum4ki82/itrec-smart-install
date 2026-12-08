-- ITREC Smart Install · FASE 1 · Row Level Security
-- Regla única: cada usuario solo ve y modifica sus propias filas (owner_id = auth.uid()).
-- Las claves foráneas compuestas (padre_id, owner_id) impiden colgar filas de un padre ajeno.
-- El rol anon no tiene ninguna política: sin sesión no se accede a nada.

alter table public.profiles enable row level security;
create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Tablas editables: select / insert / update / delete del propietario.
do $$
declare
  t text;
begin
  foreach t in array array[
    'clients', 'projects', 'rooms', 'walls', 'photos', 'measurements', 'circuits',
    'elements', 'routes', 'suppliers', 'materials', 'estimates', 'estimate_items'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using (owner_id = (select auth.uid()))', t);
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated with check (owner_id = (select auth.uid()))', t);
    execute format('create policy %1$s_update on public.%1$I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format('create policy %1$s_delete on public.%1$I for delete to authenticated using (owner_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- Registros inmutables: solo lectura e inserción (las versiones y los análisis de IA no se reescriben).
do $$
declare
  t text;
begin
  foreach t in array array['project_versions', 'ai_analyses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using (owner_id = (select auth.uid()))', t);
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated with check (owner_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- Documentos: se generan y se pueden borrar, pero no se modifican.
alter table public.documents enable row level security;
create policy documents_select on public.documents for select to authenticated using (owner_id = (select auth.uid()));
create policy documents_insert on public.documents for insert to authenticated with check (owner_id = (select auth.uid()));
create policy documents_delete on public.documents for delete to authenticated using (owner_id = (select auth.uid()));

-- Defensa en profundidad: anon no recibe privilegios sobre las tablas de negocio.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- Las funciones de disparador no deben poder invocarse como RPC.
revoke execute on function public.touch_row() from public, anon, authenticated;
revoke execute on function public.stamp_validation() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
