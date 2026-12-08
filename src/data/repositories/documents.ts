import type { Mat3 } from '@/domain/geometry/homography';
import { computeTakeoff, type Takeoff } from '@/domain/quantities/takeoff';
import type { DocCircuit, DocClient, DocEstimate, DocProject, DocRoom } from '@/documents/builders';
import type { Company } from '@/documents/layout';
import type { LocalDb } from '@/data/local/db';
import type { EstimateRow, PhotoRow } from '@/data/model';
import type { RemoteGateway } from '@/data/sync/gateway';
import { estimateTotals } from './estimates';
import { elementPlacement } from './installation';
import { loadTakeoffData } from './quantities';

/**
 * Reúne del dispositivo lo que necesitan los documentos PDF de un proyecto. Las fotos que
 * no están en el dispositivo se descargan del almacenamiento privado; si no hay conexión,
 * el documento sale igualmente, con un hueco que lo indica.
 */

export interface ProjectDocData {
  readonly company: Company;
  readonly project: DocProject;
  readonly client: DocClient | null;
  readonly rooms: readonly DocRoom[];
  readonly circuits: readonly DocCircuit[];
  readonly takeoff: Takeoff;
  readonly estimates: readonly (DocEstimate & { readonly id: string })[];
}

const INSTALLATION_LABEL: Record<string, string> = { vivienda: 'Vivienda', local_comercial: 'Local comercial', oficina: 'Oficina', garaje: 'Garaje', otro: 'Otro' };

export async function companyOf(db: LocalDb, userId: string): Promise<Company> {
  const p = await db.profiles.get(userId);
  return { name: p?.company_name || p?.full_name || 'ITREC', taxId: p?.tax_id ?? null, address: p?.address ?? null, phone: p?.phone ?? null, email: p?.email ?? null };
}

export async function estimateDoc(db: LocalDb, estimate: EstimateRow): Promise<DocEstimate & { readonly id: string }> {
  const items = (await db.estimate_items.where('estimate_id').equals(estimate.id).toArray()).sort((a, b) => a.position - b.position);
  const materialIds = items.map((i) => i.material_id).filter((id): id is string => !!id);
  const materials = new Map((await db.materials.bulkGet(materialIds)).filter((m) => !!m).map((m) => [m.id, m]));
  return {
    id: estimate.id,
    number: estimate.number,
    revision: estimate.revision,
    status: estimate.status,
    issueDate: estimate.issue_date,
    validUntil: estimate.valid_until,
    labourCents: estimate.labour_cents,
    travelCents: estimate.travel_cents,
    extrasCents: estimate.extras_cents,
    discountPct: estimate.discount_pct,
    vatRate: estimate.vat_rate,
    notes: estimate.notes,
    terms: estimate.terms,
    items: items.map((i) => ({
      description: i.description,
      unit: i.unit,
      qtyPurchase: i.qty_purchase,
      unitPriceCents: i.unit_price_cents,
      discountPct: i.discount_pct,
      code: (i.material_id && materials.get(i.material_id)?.code) || null,
    })),
    totals: estimateTotals(estimate, items),
  };
}

async function photoBlob(db: LocalDb, remote: RemoteGateway, photo: PhotoRow): Promise<Blob | null> {
  const path = photo.storage_path_derived;
  if (!path) return null;
  const local = await db.files.get(path);
  if (local) return local.blob;
  const result = await remote.download('photos-derived', path);
  if (result.kind !== 'ok') return null;
  await db.files.put({ path, bucket: 'photos-derived', rowId: photo.id, blob: result.value, contentType: result.value.type || 'image/jpeg', uploaded: true });
  return result.value;
}

export async function loadProjectDocData(
  { db, remote, userId }: { db: LocalDb; remote: RemoteGateway; userId: string },
  projectId: string,
  options: { readonly photos: boolean; readonly toJpeg: (blob: Blob) => Promise<Uint8Array | null> },
): Promise<ProjectDocData> {
  const project = await db.projects.get(projectId);
  if (!project) throw new Error('El proyecto ya no existe en este dispositivo.');
  const [company, client, data, circuitRows, estimateRows] = await Promise.all([
    companyOf(db, userId),
    project.client_id ? db.clients.get(project.client_id) : Promise.resolve(undefined),
    loadTakeoffData(db, projectId),
    db.circuits.where('project_id').equals(projectId).sortBy('code'),
    db.estimates.where('project_id').equals(projectId).toArray(),
  ]);
  const wallIds = data.rooms.flatMap((r) => r.layout.walls.map((w) => w.id));
  const photoRows = options.photos ? (await db.photos.where('wall_id').anyOf(wallIds).toArray()).filter((p) => p.homography && p.width_px && p.height_px) : [];

  const rooms: DocRoom[] = [];
  for (const r of data.rooms) {
    const roomWalls = new Set(r.layout.walls.map((w) => w.id));
    const photos = [];
    for (const p of photoRows.filter((x) => x.wall_id && roomWalls.has(x.wall_id))) {
      const blob = await photoBlob(db, remote, p);
      photos.push({
        wallId: p.wall_id as string,
        jpeg: blob ? await options.toJpeg(blob) : null,
        width: p.width_px as number,
        height: p.height_px as number,
        homography: p.homography as unknown as Mat3,
        errorMm: p.calibration_error_mm,
      });
    }
    const elements = data.elements.filter((e) => e.room_id === r.id);
    const routes = data.routes.filter((x) => x.room_id === r.id);
    rooms.push({
      name: r.name,
      layout: r.layout,
      ceilingHeightMm: r.row.ceiling_height_mm,
      elements: elements.flatMap((e) => {
        if (e.status !== 'accepted') return [];
        const p = elementPlacement(e.row);
        if (!p) return [];
        return [{ id: e.id, type: e.row.type, point: p.surface === 'wall' ? { surface: 'wall' as const, wall_id: p.wallId, u: p.u, v: p.v } : { surface: p.surface, x: p.x, y: p.y } }];
      }),
      routes: routes.filter((x) => x.status === 'accepted').map((x) => ({ id: x.id, channel: x.channel_type, path: x.path })),
      photos,
      proposedCount: [...elements, ...routes].filter((x) => x.status === 'proposed').length,
    });
  }

  const estimates = await Promise.all(
    estimateRows.sort((a, b) => a.number.localeCompare(b.number) || a.revision - b.revision).map((e) => estimateDoc(db, e)),
  );

  return {
    company,
    project: { title: project.title, code: project.code, siteAddress: project.site_address, installationType: INSTALLATION_LABEL[project.installation_type] ?? project.installation_type, notes: project.notes },
    client: client ? { name: client.name, nif: client.nif, address: client.address, phone: client.phone, email: client.email } : null,
    rooms,
    circuits: circuitRows.map((c) => ({ code: c.code, description: c.description, sectionMm2: c.conductor_section_mm2, breakerA: c.breaker_rating_a, rcdMa: c.rcd_sensitivity_ma })),
    takeoff: computeTakeoff(data),
    estimates,
  };
}
