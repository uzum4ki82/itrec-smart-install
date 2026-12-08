-- ITREC Smart Install · FASE 1 · Índices para las claves foráneas compuestas
-- El asesor de rendimiento de Supabase detectó 26 claves (padre_id, owner_id) sin índice que las cubra.
-- Se sustituyen los índices de una columna por índices compuestos (padre_id, owner_id).

drop index if exists public.ai_analyses_photo_idx;
drop index if exists public.documents_estimate_idx;
drop index if exists public.documents_project_idx;
drop index if exists public.documents_version_idx;
drop index if exists public.elements_circuit_idx;
drop index if exists public.elements_room_idx;
drop index if exists public.elements_analysis_idx;
drop index if exists public.elements_wall_idx;
drop index if exists public.estimate_items_estimate_idx;
drop index if exists public.estimate_items_material_idx;
drop index if exists public.estimates_project_idx;
drop index if exists public.estimates_version_idx;
drop index if exists public.materials_supplier_idx;
drop index if exists public.measurements_photo_idx;
drop index if exists public.measurements_wall_idx;
drop index if exists public.photos_wall_idx;
drop index if exists public.projects_client_idx;
drop index if exists public.rooms_project_idx;
drop index if exists public.routes_circuit_idx;
drop index if exists public.routes_from_idx;
drop index if exists public.routes_room_idx;
drop index if exists public.routes_analysis_idx;
drop index if exists public.routes_to_idx;
drop index if exists public.walls_room_idx;

create index ai_analyses_photo_id_owner_idx on public.ai_analyses (photo_id, owner_id);
create index circuits_project_id_owner_idx on public.circuits (project_id, owner_id);
create index documents_estimate_id_owner_idx on public.documents (estimate_id, owner_id);
create index documents_project_id_owner_idx on public.documents (project_id, owner_id);
create index documents_project_version_id_owner_idx on public.documents (project_version_id, owner_id);
create index elements_circuit_id_owner_idx on public.elements (circuit_id, owner_id);
create index elements_room_id_owner_idx on public.elements (room_id, owner_id);
create index elements_source_analysis_id_owner_idx on public.elements (source_analysis_id, owner_id);
create index elements_wall_id_owner_idx on public.elements (wall_id, owner_id);
create index estimate_items_estimate_id_owner_idx on public.estimate_items (estimate_id, owner_id);
create index estimate_items_material_id_owner_idx on public.estimate_items (material_id, owner_id);
create index estimates_project_id_owner_idx on public.estimates (project_id, owner_id);
create index estimates_project_version_id_owner_idx on public.estimates (project_version_id, owner_id);
create index materials_supplier_id_owner_idx on public.materials (supplier_id, owner_id);
create index measurements_photo_id_owner_idx on public.measurements (photo_id, owner_id);
create index measurements_wall_id_owner_idx on public.measurements (wall_id, owner_id);
create index photos_wall_id_owner_idx on public.photos (wall_id, owner_id);
create index project_versions_project_id_owner_idx on public.project_versions (project_id, owner_id);
create index projects_client_id_owner_idx on public.projects (client_id, owner_id);
create index rooms_project_id_owner_idx on public.rooms (project_id, owner_id);
create index routes_circuit_id_owner_idx on public.routes (circuit_id, owner_id);
create index routes_from_element_id_owner_idx on public.routes (from_element_id, owner_id);
create index routes_room_id_owner_idx on public.routes (room_id, owner_id);
create index routes_source_analysis_id_owner_idx on public.routes (source_analysis_id, owner_id);
create index routes_to_element_id_owner_idx on public.routes (to_element_id, owner_id);
create index walls_room_id_owner_idx on public.walls (room_id, owner_id);
