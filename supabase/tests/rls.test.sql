-- Pruebas de aislamiento entre usuarios (RLS + claves foráneas compuestas).
-- Se ejecutan con: npm run test:rls   (PostgreSQL local desechable)
\set ON_ERROR_STOP on
\set QUIET on

-- Usuarios de prueba (solo existen en la base local desechable).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'usuario-a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'usuario-b@test.local');

-- =========================================================================
-- Usuario A crea una cadena completa de datos
-- =========================================================================
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

insert into public.clients (id, name) values ('10000000-0000-0000-0000-000000000001', 'Cliente A');
insert into public.projects (id, client_id, code, title) values ('10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'A-001', 'Reforma piso A');
insert into public.project_versions (id, project_id, version_number, snapshot, reason) values ('10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 1, '{}', 'prueba');
insert into public.rooms (id, project_id, name, room_type, ceiling_height_mm) values ('10000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000002', 'Cocina', 'cocina', 2600);
insert into public.walls (id, room_id, label, length_mm, height_mm) values ('10000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000004', 'Pared 1', 3200, 2600);
insert into public.photos (id, wall_id, storage_path_original, mime_type, width_px, height_px) values ('10000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000a/p1/foto.jpg', 'image/jpeg', 4000, 3000);
insert into public.measurements (wall_id, photo_id, kind, value_mm) values ('10000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000006', 'control', 1500);
insert into public.circuits (id, project_id, code, conductor_section_mm2) values ('10000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-000000000002', 'C1', 1.5);
insert into public.ai_analyses (id, photo_id, provider, model, prompt_version, parsed, valid) values ('10000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000006', 'test', 'test', 'v0', '{}', true);
insert into public.elements (id, room_id, wall_id, circuit_id, type, surface, u_mm, v_mm, status) values ('10000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000007', 'socket', 'wall', 500, 300, 'accepted');
insert into public.routes (id, room_id, channel_type, path, to_element_id) values ('10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000004', 'embedded_tube', '[{"u":0,"v":2300},{"u":500,"v":2300}]', '10000000-0000-0000-0000-000000000009');
insert into public.suppliers (id, name) values ('10000000-0000-0000-0000-00000000000b', 'Proveedor A');
insert into public.materials (id, supplier_id, code, description, category, unit, purchase_price_cents, sale_price_cents) values ('10000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000b', 'M-1', 'Material de prueba', 'tube', 'm', 75, 100);
insert into public.estimates (id, project_id, number) values ('10000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-000000000002', 'P-0001');
insert into public.estimate_items (estimate_id, material_id, description, unit, qty_purchase, unit_price_cents) values ('10000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-00000000000c', 'Línea', 'm', 10, 100);
insert into public.documents (project_id, project_version_id, kind, storage_path) values ('10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', 'plan_2d', '00000000-0000-0000-0000-00000000000a/p1/plano.pdf');
insert into storage.objects (bucket_id, name) values
  ('photos-original', '00000000-0000-0000-0000-00000000000a/p1/foto.jpg'),
  ('photos-derived', '00000000-0000-0000-0000-00000000000a/p1/foto-1600.jpg'),
  ('documents', '00000000-0000-0000-0000-00000000000a/p1/plano.pdf');

do $$
declare
  r record;
  n integer;
begin
  -- A ve sus propios datos en las 18 tablas.
  for r in select unnest(array['profiles','clients','projects','project_versions','rooms','walls','photos','measurements',
      'circuits','ai_analyses','elements','routes','suppliers','materials','estimates','estimate_items','documents']) as t loop
    execute format('select count(*) from public.%I', r.t) into n;
    assert n = 1, format('A debería ver 1 fila en %s y ve %s', r.t, n);
  end loop;

  -- Al aceptar, se registra el validador.
  assert (select validated_by from public.elements where id = '10000000-0000-0000-0000-000000000009') = '00000000-0000-0000-0000-00000000000a',
    'el elemento aceptado debe registrar a A como validador';

  -- La validación no se puede falsificar.
  update public.elements set validated_by = '00000000-0000-0000-0000-00000000000b' where id = '10000000-0000-0000-0000-000000000009';
  assert (select validated_by from public.elements where id = '10000000-0000-0000-0000-000000000009') = '00000000-0000-0000-0000-00000000000a',
    'validated_by no debe poder reescribirse';

  -- version se incrementa en cada modificación.
  assert (select version from public.elements where id = '10000000-0000-0000-0000-000000000009') = 2, 'version debería ser 2';

  -- Margen calculado por la base de datos: (100 - 75) / 100 = 25 %.
  assert (select margin_pct from public.materials where id = '10000000-0000-0000-0000-00000000000c') = 25.00, 'margen 25 %';

  -- El original de una foto no se puede modificar.
  update storage.objects set name = name || '.x' where bucket_id = 'photos-original';
  get diagnostics n = row_count;
  assert n = 0, 'el original de la foto no debe poder modificarse';

  -- Un presupuesto con total incoherente se rechaza.
  begin
    update public.estimates set taxable_base_cents = 1000, vat_cents = 210, total_cents = 1200 where id = '10000000-0000-0000-0000-00000000000d';
    raise exception 'FALLO: se aceptó un total distinto de base + IVA';
  exception when check_violation then null;
  end;

  -- Un presupuesto emitido sin versión del diseño se rechaza.
  begin
    update public.estimates set status = 'issued', taxable_base_cents = 1000, vat_cents = 210, total_cents = 1210 where id = '10000000-0000-0000-0000-00000000000d';
    raise exception 'FALLO: se emitió un presupuesto sin versión del diseño';
  exception when check_violation then null;
  end;

  -- Un elemento de pared sin coordenadas de pared se rechaza.
  begin
    insert into public.elements (room_id, type, surface, x_mm, y_mm) values ('10000000-0000-0000-0000-000000000004', 'socket', 'wall', 1, 1);
    raise exception 'FALLO: se aceptó un elemento de pared sin wall_id/u/v';
  exception when check_violation then null;
  end;

  -- Las versiones del proyecto son inmutables (no hay política de update).
  update public.project_versions set reason = 'cambiada';
  get diagnostics n = row_count;
  assert n = 0, 'las versiones de proyecto no deben poder modificarse';
end;
$$;

-- =========================================================================
-- Usuario B intenta acceder a los datos de A
-- =========================================================================
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';

do $$
declare
  r record;
  n integer;
begin
  for r in select unnest(array['clients','projects','project_versions','rooms','walls','photos','measurements',
      'circuits','ai_analyses','elements','routes','suppliers','materials','estimates','estimate_items','documents']) as t loop
    execute format('select count(*) from public.%I', r.t) into n;
    assert n = 0, format('B ve %s filas ajenas en %s', n, r.t);

    execute format('update public.%I set owner_id = owner_id', r.t);
    get diagnostics n = row_count;
    assert n = 0, format('B modificó %s filas ajenas en %s', n, r.t);

    execute format('delete from public.%I', r.t);
    get diagnostics n = row_count;
    assert n = 0, format('B borró %s filas ajenas en %s', n, r.t);
  end loop;

  -- B solo ve su propio perfil.
  select count(*) into n from public.profiles;
  assert n = 1, 'B debe ver solo su perfil';
  update public.profiles set full_name = 'x' where id = '00000000-0000-0000-0000-00000000000a';
  get diagnostics n = row_count;
  assert n = 0, 'B no debe modificar el perfil de A';

  -- B no puede crear filas a nombre de A.
  begin
    insert into public.clients (owner_id, name) values ('00000000-0000-0000-0000-00000000000a', 'Intruso');
    raise exception 'FALLO: B creó un cliente a nombre de A';
  exception when insufficient_privilege then null;
  end;

  -- B no puede colgar filas de un proyecto de A aunque conozca su id.
  begin
    insert into public.rooms (project_id, name) values ('10000000-0000-0000-0000-000000000002', 'Intrusa');
    raise exception 'FALLO: B colgó una habitación de un proyecto de A';
  exception when foreign_key_violation then null;
  end;

  begin
    insert into public.projects (client_id, code, title) values ('10000000-0000-0000-0000-000000000001', 'B-1', 'Usa cliente de A');
    raise exception 'FALLO: B usó un cliente de A';
  exception when foreign_key_violation then null;
  end;

  -- Almacenamiento: B no ve, no sube a la carpeta de A y no borra.
  select count(*) into n from storage.objects;
  assert n = 0, format('B ve %s archivos ajenos', n);
  delete from storage.objects;
  get diagnostics n = row_count;
  assert n = 0, 'B borró archivos ajenos';
  begin
    insert into storage.objects (bucket_id, name) values ('photos-original', '00000000-0000-0000-0000-00000000000a/p1/intruso.jpg');
    raise exception 'FALLO: B subió un archivo a la carpeta de A';
  exception when insufficient_privilege then null;
  end;

  -- B sí puede trabajar en su propia carpeta.
  insert into storage.objects (bucket_id, name) values ('photos-original', '00000000-0000-0000-0000-00000000000b/p9/foto.jpg');
end;
$$;

-- =========================================================================
-- Sin sesión (anon): ningún acceso
-- =========================================================================
reset role;
set request.jwt.claims = '';
set role anon;

do $$
begin
  begin
    perform count(*) from public.projects;
    raise exception 'FALLO: anon pudo consultar projects';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- =========================================================================
-- Un proceso de servidor (sin usuario) no puede aceptar propuestas
-- =========================================================================
reset role;
set role service_role;
do $$
begin
  begin
    insert into public.elements (owner_id, room_id, wall_id, type, surface, u_mm, v_mm, origin, status)
    values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000005',
            'socket', 'wall', 100, 300, 'ai_detected', 'accepted');
    raise exception 'FALLO: se aceptó una propuesta sin usuario validador';
  exception when check_violation then null;
  end;
end;
$$;

reset role;
\echo 'RLS: todas las pruebas superadas'
