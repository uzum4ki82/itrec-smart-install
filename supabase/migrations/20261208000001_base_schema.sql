-- ITREC Smart Install · FASE 1 · Esquema base
-- Convenciones:
--   * Longitudes en milímetros (numeric), dinero en céntimos (bigint).
--   * Toda tabla de negocio lleva owner_id. Las tablas hijas referencian al padre con
--     una clave foránea compuesta (padre_id, owner_id): la base de datos garantiza que
--     un hijo nunca pertenece a un usuario distinto del de su padre.
--   * Solo los elementos y recorridos con status = 'accepted' cuentan en mediciones.

-- ---------------------------------------------------------------------------
-- Tipos enumerados
-- ---------------------------------------------------------------------------
create type public.project_status as enum (
  'draft', 'surveying', 'designing', 'quoted', 'accepted', 'in_progress', 'completed', 'cancelled'
);
create type public.installation_type as enum (
  'vivienda', 'local_comercial', 'oficina', 'garaje', 'otro'
);
create type public.room_type as enum (
  'salon', 'dormitorio', 'cocina', 'bano', 'aseo', 'pasillo', 'terraza', 'garaje', 'local', 'oficina', 'otro'
);
create type public.tri_state as enum ('yes', 'no', 'unknown');
create type public.calibration_quality as enum ('uncalibrated', 'good', 'review', 'invalid');
create type public.measurement_kind as enum ('wall_length', 'wall_height', 'calibration', 'control', 'dimension');
create type public.measurement_source as enum ('tape', 'laser', 'plan', 'other');
create type public.element_type as enum (
  'socket', 'switch', 'light_point', 'junction_box', 'mechanism_box', 'feed_point', 'panel',
  'door', 'window', 'existing_mechanism', 'obstacle', 'inspection_zone'
);
create type public.surface_kind as enum ('wall', 'ceiling', 'floor');
create type public.data_origin as enum ('ai_detected', 'ai_estimated', 'user_created', 'user_confirmed', 'unknown');
create type public.review_status as enum ('proposed', 'accepted', 'rejected');
create type public.channel_type as enum ('embedded_tube', 'surface_tube', 'trunking');
create type public.material_category as enum (
  'conductor', 'tube', 'trunking', 'box', 'mechanism', 'protection', 'accessory', 'auxiliary', 'labour', 'other'
);
create type public.estimate_status as enum ('draft', 'issued', 'accepted', 'rejected', 'superseded');
create type public.document_kind as enum (
  'annotated_photo', 'plan_2d', 'materials_list', 'measurements_report', 'estimate', 'project_report'
);

-- ---------------------------------------------------------------------------
-- Funciones auxiliares
-- ---------------------------------------------------------------------------
-- Mantiene updated_at y un contador de versión para la sincronización optimista.
create or replace function public.touch_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end;
$$;

-- Al aceptar una propuesta se registra quién la validó. Sin usuario autenticado
-- (por ejemplo, un proceso de servidor) no se puede aceptar: lo impide el CHECK.
create or replace function public.stamp_validation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'accepted' then
    if tg_op = 'UPDATE' and old.status = 'accepted' then
      -- La validación existente no se puede reescribir.
      new.validated_by := old.validated_by;
      new.validated_at := old.validated_at;
    else
      new.validated_by := (select auth.uid());
      new.validated_at := now();
    end if;
  else
    new.validated_by := null;
    new.validated_at := null;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles (1:1 con auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  company_name text,
  tax_id text,
  phone text,
  email text,
  address text,
  logo_path text,
  default_vat_rate numeric(5, 2) not null default 21 check (default_vat_rate between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  nif text,
  phone text,
  email text,
  address text,
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id)
);

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid,
  code text not null check (length(trim(code)) > 0),
  title text not null check (length(trim(title)) > 0),
  status public.project_status not null default 'draft',
  installation_type public.installation_type not null default 'vivienda',
  site_address text,
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id),
  unique (owner_id, code),
  foreign key (client_id, owner_id) references public.clients (id, owner_id) on delete restrict
);

-- ---------------------------------------------------------------------------
-- project_versions (instantáneas inmutables del diseño)
-- ---------------------------------------------------------------------------
create table public.project_versions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  version_number integer not null check (version_number > 0),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  reason text not null check (length(trim(reason)) > 0),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  unique (project_id, version_number),
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- rooms
-- ---------------------------------------------------------------------------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  room_type public.room_type not null default 'otro',
  ceiling_height_mm numeric(8, 1) check (ceiling_height_mm > 0),
  order_index integer not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id),
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- walls (sistema local: u a lo largo de la pared, v en altura; mm)
-- ---------------------------------------------------------------------------
create table public.walls (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  room_id uuid not null,
  label text not null check (length(trim(label)) > 0),
  order_index integer not null default 0,
  length_mm numeric(9, 1) check (length_mm > 0),
  height_mm numeric(8, 1) check (height_mm > 0),
  start_x_mm numeric(9, 1),
  start_y_mm numeric(9, 1),
  end_x_mm numeric(9, 1),
  end_y_mm numeric(9, 1),
  structural public.tri_state not null default 'unknown',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id),
  foreign key (room_id, owner_id) references public.rooms (id, owner_id) on delete cascade,
  check (
    (start_x_mm is null and start_y_mm is null and end_x_mm is null and end_y_mm is null)
    or (start_x_mm is not null and start_y_mm is not null and end_x_mm is not null and end_y_mm is not null)
  )
);

-- ---------------------------------------------------------------------------
-- photos (el original es inmutable; la homografía mapea pared(mm) -> imagen(px))
-- ---------------------------------------------------------------------------
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wall_id uuid not null,
  storage_path_original text not null unique,
  storage_path_derived text unique,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif')),
  width_px integer not null check (width_px > 0),
  height_px integer not null check (height_px > 0),
  rotation_deg smallint not null default 0 check (rotation_deg in (0, 90, 180, 270)),
  crop jsonb check (crop is null or jsonb_typeof(crop) = 'object'),
  homography jsonb check (
    homography is null or (jsonb_typeof(homography) = 'array' and jsonb_array_length(homography) = 9)
  ),
  calibration_points jsonb check (calibration_points is null or jsonb_typeof(calibration_points) = 'array'),
  calibration_error_mm numeric(8, 2) check (calibration_error_mm >= 0),
  calibration_quality public.calibration_quality not null default 'uncalibrated',
  captured_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id),
  foreign key (wall_id, owner_id) references public.walls (id, owner_id) on delete cascade,
  -- Una foto calibrada debe tener homografía y error de control medido.
  check (
    calibration_quality = 'uncalibrated'
    or (homography is not null and calibration_error_mm is not null)
  ),
  -- La ruta del original empieza por el id del propietario (misma regla que Storage).
  check (split_part(storage_path_original, '/', 1) = owner_id::text)
);

-- ---------------------------------------------------------------------------
-- measurements
-- ---------------------------------------------------------------------------
create table public.measurements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wall_id uuid not null,
  photo_id uuid,
  kind public.measurement_kind not null,
  value_mm numeric(9, 1) not null check (value_mm > 0),
  image_points jsonb check (image_points is null or jsonb_typeof(image_points) = 'array'),
  source public.measurement_source not null default 'tape',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  foreign key (wall_id, owner_id) references public.walls (id, owner_id) on delete cascade,
  foreign key (photo_id, owner_id) references public.photos (id, owner_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- circuits
-- ---------------------------------------------------------------------------
create table public.circuits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  code text not null check (length(trim(code)) > 0),
  description text,
  conductor_section_mm2 numeric(6, 2) check (conductor_section_mm2 > 0),
  phase_conductors smallint not null default 1 check (phase_conductors between 1 and 3),
  has_neutral boolean not null default true,
  has_protective boolean not null default true,
  breaker_rating_a numeric(6, 1) check (breaker_rating_a > 0),
  rcd_sensitivity_ma numeric(6, 1) check (rcd_sensitivity_ma > 0),
  design_current_a numeric(7, 2) check (design_current_a >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id),
  unique (project_id, code),
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- ai_analyses (registro inmutable de cada respuesta de IA)
-- ---------------------------------------------------------------------------
create table public.ai_analyses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  photo_id uuid not null,
  provider text not null,
  model text not null,
  prompt_version text not null,
  raw_response jsonb,
  parsed jsonb,
  valid boolean not null,
  validation_errors jsonb,
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  cost_estimate_cents integer check (cost_estimate_cents >= 0),
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (photo_id, owner_id) references public.photos (id, owner_id) on delete cascade,
  check (valid = (parsed is not null))
);

-- ---------------------------------------------------------------------------
-- elements (mecanismos, cajas, puntos de luz, aberturas, obstáculos, zonas a inspeccionar)
-- ---------------------------------------------------------------------------
create table public.elements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  room_id uuid not null,
  circuit_id uuid,
  wall_id uuid,
  source_analysis_id uuid,
  type public.element_type not null,
  surface public.surface_kind not null,
  u_mm numeric(9, 1),
  v_mm numeric(9, 1),
  x_mm numeric(9, 1),
  y_mm numeric(9, 1),
  width_mm numeric(9, 1) check (width_mm > 0),
  height_mm numeric(9, 1) check (height_mm > 0),
  properties jsonb not null default '{}'::jsonb check (jsonb_typeof(properties) = 'object'),
  origin public.data_origin not null default 'user_created',
  status public.review_status not null default 'proposed',
  confidence numeric(4, 3) check (confidence between 0 and 1),
  validated_by uuid references auth.users (id) on delete set null,
  validated_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id),
  foreign key (room_id, owner_id) references public.rooms (id, owner_id) on delete cascade,
  foreign key (wall_id, owner_id) references public.walls (id, owner_id) on delete cascade,
  foreign key (circuit_id, owner_id) references public.circuits (id, owner_id) on delete set null (circuit_id),
  foreign key (source_analysis_id, owner_id) references public.ai_analyses (id, owner_id) on delete set null (source_analysis_id),
  check (
    (surface = 'wall' and wall_id is not null and u_mm is not null and v_mm is not null and x_mm is null and y_mm is null)
    or (surface <> 'wall' and x_mm is not null and y_mm is not null and u_mm is null and v_mm is null)
  ),
  check (status <> 'accepted' or (validated_by is not null and validated_at is not null)),
  -- Lo que la IA no puede ver no se acepta como instalación identificada.
  check (not (origin = 'unknown' and status = 'accepted' and type not in ('inspection_zone', 'obstacle')))
);

-- ---------------------------------------------------------------------------
-- routes (polilínea de nodos en coordenadas de superficie)
-- ---------------------------------------------------------------------------
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  room_id uuid not null,
  circuit_id uuid,
  from_element_id uuid,
  to_element_id uuid,
  source_analysis_id uuid,
  channel_type public.channel_type not null,
  nominal_diameter_mm numeric(5, 1) check (nominal_diameter_mm > 0),
  path jsonb not null check (jsonb_typeof(path) = 'array' and jsonb_array_length(path) >= 2),
  origin public.data_origin not null default 'user_created',
  status public.review_status not null default 'proposed',
  validated_by uuid references auth.users (id) on delete set null,
  validated_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id),
  foreign key (room_id, owner_id) references public.rooms (id, owner_id) on delete cascade,
  foreign key (circuit_id, owner_id) references public.circuits (id, owner_id) on delete set null (circuit_id),
  foreign key (from_element_id, owner_id) references public.elements (id, owner_id) on delete set null (from_element_id),
  foreign key (to_element_id, owner_id) references public.elements (id, owner_id) on delete set null (to_element_id),
  foreign key (source_analysis_id, owner_id) references public.ai_analyses (id, owner_id) on delete set null (source_analysis_id),
  check (status <> 'accepted' or (validated_by is not null and validated_at is not null))
);

-- ---------------------------------------------------------------------------
-- suppliers y materials (catálogo editable; ningún precio viene predefinido)
-- ---------------------------------------------------------------------------
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  contact_name text,
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id)
);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  supplier_id uuid,
  code text not null check (length(trim(code)) > 0),
  description text not null check (length(trim(description)) > 0),
  category public.material_category not null,
  unit text not null check (unit in ('m', 'ud', 'rollo', 'caja', 'h', 'kg', 'otro')),
  purchase_price_cents bigint check (purchase_price_cents >= 0),
  sale_price_cents bigint check (sale_price_cents >= 0),
  margin_pct numeric(7, 2) generated always as (
    case when sale_price_cents > 0 and purchase_price_cents is not null
      then round((sale_price_cents - purchase_price_cents)::numeric * 100 / sale_price_cents, 2)
    end
  ) stored,
  waste_pct numeric(5, 2) not null default 0 check (waste_pct between 0 and 100),
  commercial_unit_qty numeric(10, 3) not null default 1 check (commercial_unit_qty > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id),
  unique (owner_id, code),
  foreign key (supplier_id, owner_id) references public.suppliers (id, owner_id) on delete set null (supplier_id)
);

-- ---------------------------------------------------------------------------
-- estimates y estimate_items
-- Los totales los calcula el dominio (céntimos) y se guardan para emitir el documento;
-- las pruebas del dominio verifican sumas, descuentos e IVA.
-- ---------------------------------------------------------------------------
create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  project_version_id uuid,
  number text not null check (length(trim(number)) > 0),
  revision integer not null default 1 check (revision > 0),
  status public.estimate_status not null default 'draft',
  issue_date date,
  valid_until date,
  labour_cents bigint not null default 0 check (labour_cents >= 0),
  travel_cents bigint not null default 0 check (travel_cents >= 0),
  extras_cents bigint not null default 0 check (extras_cents >= 0),
  discount_pct numeric(5, 2) not null default 0 check (discount_pct between 0 and 100),
  vat_rate numeric(5, 2) not null default 21 check (vat_rate between 0 and 100),
  subtotal_cents bigint check (subtotal_cents >= 0),
  taxable_base_cents bigint check (taxable_base_cents >= 0),
  vat_cents bigint check (vat_cents >= 0),
  total_cents bigint check (total_cents >= 0),
  terms text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (id, owner_id),
  unique (owner_id, number, revision),
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade,
  foreign key (project_version_id, owner_id) references public.project_versions (id, owner_id) on delete restrict,
  check (valid_until is null or issue_date is null or valid_until >= issue_date),
  -- Un presupuesto emitido debe apuntar a la versión exacta del diseño y tener totales.
  check (
    status = 'draft'
    or (project_version_id is not null and total_cents is not null and taxable_base_cents is not null and vat_cents is not null)
  ),
  check (total_cents is null or taxable_base_cents is null or vat_cents is null or total_cents = taxable_base_cents + vat_cents)
);

create table public.estimate_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  estimate_id uuid not null,
  material_id uuid,
  position integer not null default 0,
  description text not null check (length(trim(description)) > 0),
  unit text not null,
  qty_installed numeric(12, 3) not null default 0 check (qty_installed >= 0),
  qty_purchase numeric(12, 3) not null check (qty_purchase >= 0),
  unit_price_cents bigint not null check (unit_price_cents >= 0),
  discount_pct numeric(5, 2) not null default 0 check (discount_pct between 0 and 100),
  line_total_cents bigint check (line_total_cents >= 0),
  source_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(source_refs) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  foreign key (estimate_id, owner_id) references public.estimates (id, owner_id) on delete cascade,
  foreign key (material_id, owner_id) references public.materials (id, owner_id) on delete set null (material_id)
);

-- ---------------------------------------------------------------------------
-- documents
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  project_version_id uuid not null,
  estimate_id uuid,
  kind public.document_kind not null,
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade,
  foreign key (project_version_id, owner_id) references public.project_versions (id, owner_id) on delete restrict,
  foreign key (estimate_id, owner_id) references public.estimates (id, owner_id) on delete restrict,
  check (kind <> 'estimate' or estimate_id is not null),
  check (split_part(storage_path, '/', 1) = owner_id::text)
);

-- ---------------------------------------------------------------------------
-- Disparadores de updated_at / version y de validación
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'clients', 'projects', 'rooms', 'walls', 'photos', 'measurements', 'circuits',
    'elements', 'routes', 'suppliers', 'materials', 'estimates', 'estimate_items'
  ] loop
    execute format('create trigger touch_%1$s before update on public.%1$I for each row execute function public.touch_row()', t);
  end loop;
end;
$$;

create trigger stamp_validation_elements before insert or update on public.elements
  for each row execute function public.stamp_validation();
create trigger stamp_validation_routes before insert or update on public.routes
  for each row execute function public.stamp_validation();

-- ---------------------------------------------------------------------------
-- Índices: owner_id y cada clave foránea
-- ---------------------------------------------------------------------------
create index clients_owner_idx on public.clients (owner_id);
create index projects_client_idx on public.projects (client_id);
create index projects_owner_status_idx on public.projects (owner_id, status) where archived_at is null;
create index project_versions_owner_idx on public.project_versions (owner_id);
create index rooms_project_idx on public.rooms (project_id);
create index rooms_owner_idx on public.rooms (owner_id);
create index walls_room_idx on public.walls (room_id);
create index walls_owner_idx on public.walls (owner_id);
create index photos_wall_idx on public.photos (wall_id);
create index photos_owner_idx on public.photos (owner_id);
create index measurements_wall_idx on public.measurements (wall_id);
create index measurements_photo_idx on public.measurements (photo_id);
create index measurements_owner_idx on public.measurements (owner_id);
create index circuits_owner_idx on public.circuits (owner_id);
create index ai_analyses_photo_idx on public.ai_analyses (photo_id);
create index ai_analyses_owner_idx on public.ai_analyses (owner_id);
create index elements_room_idx on public.elements (room_id);
create index elements_wall_idx on public.elements (wall_id);
create index elements_circuit_idx on public.elements (circuit_id);
create index elements_analysis_idx on public.elements (source_analysis_id);
create index elements_owner_idx on public.elements (owner_id);
create index elements_validated_by_idx on public.elements (validated_by);
create index routes_room_idx on public.routes (room_id);
create index routes_circuit_idx on public.routes (circuit_id);
create index routes_from_idx on public.routes (from_element_id);
create index routes_to_idx on public.routes (to_element_id);
create index routes_analysis_idx on public.routes (source_analysis_id);
create index routes_owner_idx on public.routes (owner_id);
create index routes_validated_by_idx on public.routes (validated_by);
create index suppliers_owner_idx on public.suppliers (owner_id);
create index materials_supplier_idx on public.materials (supplier_id);
create index estimates_project_idx on public.estimates (project_id);
create index estimates_version_idx on public.estimates (project_version_id);
create index estimate_items_estimate_idx on public.estimate_items (estimate_id);
create index estimate_items_material_idx on public.estimate_items (material_id);
create index estimate_items_owner_idx on public.estimate_items (owner_id);
create index documents_project_idx on public.documents (project_id);
create index documents_version_idx on public.documents (project_version_id);
create index documents_estimate_idx on public.documents (estimate_id);
create index documents_owner_idx on public.documents (owner_id);
create index project_versions_created_by_idx on public.project_versions (created_by);
