-- ITREC Smart Install · FASE 1 · Almacenamiento privado
-- Rutas: {owner_id}/{project_id}/...  La primera carpeta debe ser el id del usuario.
-- photos-original: inmutable (sin política de update).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('photos-original', 'photos-original', false, 26214400,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
  ('photos-derived', 'photos-derived', false, 10485760,
    array['image/jpeg', 'image/png', 'image/webp']),
  ('documents', 'documents', false, 20971520,
    array['application/pdf'])
on conflict (id) do nothing;

create policy itrec_objects_select on storage.objects for select to authenticated
  using (
    bucket_id in ('photos-original', 'photos-derived', 'documents')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy itrec_objects_insert on storage.objects for insert to authenticated
  with check (
    bucket_id in ('photos-original', 'photos-derived', 'documents')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy itrec_objects_update on storage.objects for update to authenticated
  using (
    bucket_id in ('photos-derived', 'documents')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('photos-derived', 'documents')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy itrec_objects_delete on storage.objects for delete to authenticated
  using (
    bucket_id in ('photos-original', 'photos-derived', 'documents')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
