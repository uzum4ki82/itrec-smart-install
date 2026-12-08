import type { LocalDb } from '@/data/local/db';
import { companyOf, estimateDoc, loadProjectDocData } from '@/data/repositories/documents';
import type { RemoteGateway } from '@/data/sync/gateway';

/**
 * Genera un documento PDF del proyecto. El escritor y los dibujos se cargan solo al
 * generar, para no pesar en el arranque de la aplicación.
 */

export type ProjectDocKind = 'report' | 'plans' | 'quantities' | 'materials';

export const PROJECT_DOCS: readonly { readonly kind: ProjectDocKind; readonly label: string; readonly hint: string }[] = [
  { kind: 'report', label: 'Informe del proyecto', hint: 'Datos, habitaciones, circuitos, mediciones, presupuestos, normativa y planos.' },
  { kind: 'plans', label: 'Planos y fotos anotadas', hint: 'Planta y alzados a escala de cada habitación y sus fotos calibradas con el diseño.' },
  { kind: 'quantities', label: 'Mediciones', hint: 'Geométrica, reserva, instalada, desperdicio y compra de cada concepto.' },
  { kind: 'materials', label: 'Listado de materiales', hint: 'Lista de compra del último presupuesto o, si no hay, de las mediciones.' },
];

export interface GeneratedPdf {
  readonly bytes: Uint8Array;
  readonly filename: string;
}

interface Ctx {
  readonly db: LocalDb;
  readonly remote: RemoteGateway;
  readonly userId: string;
}

async function branding(ctx: Ctx) {
  const { loadLogoJpeg } = await import('@/documents/browser');
  const [company, logo] = await Promise.all([companyOf(ctx.db, ctx.userId), loadLogoJpeg()]);
  return { company, generatedAt: new Date(), ...(logo ? { logoJpeg: logo.jpeg, logoAspect: logo.aspect } : {}) };
}

export async function generateProjectPdf(ctx: Ctx, projectId: string, kind: ProjectDocKind): Promise<GeneratedPdf> {
  const [b, browser, builders] = await Promise.all([branding(ctx), import('@/documents/browser'), import('@/documents/builders')]);
  const data = await loadProjectDocData(ctx, projectId, { photos: kind === 'plans', toJpeg: browser.toJpegBytes });
  const name = (label: string) => browser.pdfFileName(label, data.project.code, data.project.title);
  switch (kind) {
    case 'report':
      return { bytes: builders.buildProjectReportPdf(b, data), filename: name('Informe') };
    case 'plans':
      return { bytes: builders.buildPlansPdf(b, data.project, data.rooms), filename: name('Planos') };
    case 'quantities':
      return { bytes: builders.buildQuantitiesPdf(b, data.project, data.client, data.takeoff), filename: name('Mediciones') };
    case 'materials': {
      const current = [...data.estimates].reverse().find((e) => e.status !== 'superseded' && e.status !== 'rejected');
      const rows = current ? builders.materialRowsFromEstimate(current) : builders.materialRowsFromTakeoff(data.takeoff);
      const source = current ? `Presupuesto ${current.number} (revisión ${current.revision})` : 'Mediciones del diseño (sin presupuesto)';
      return { bytes: builders.buildMaterialsListPdf(b, data.project, source, rows), filename: name('Materiales') };
    }
  }
}

export async function generateEstimatePdf(ctx: Ctx, estimateId: string): Promise<GeneratedPdf> {
  const estimate = await ctx.db.estimates.get(estimateId);
  if (!estimate) throw new Error('El presupuesto ya no existe en este dispositivo.');
  const project = await ctx.db.projects.get(estimate.project_id);
  if (!project) throw new Error('El proyecto ya no existe en este dispositivo.');
  const [b, browser, builders, doc, client] = await Promise.all([
    branding(ctx),
    import('@/documents/browser'),
    import('@/documents/builders'),
    estimateDoc(ctx.db, estimate),
    project.client_id ? ctx.db.clients.get(project.client_id) : Promise.resolve(undefined),
  ]);
  const bytes = builders.buildEstimatePdf(
    b,
    { title: project.title, code: project.code, siteAddress: project.site_address, installationType: project.installation_type, notes: project.notes },
    client ? { name: client.name, nif: client.nif, address: client.address, phone: client.phone, email: client.email } : null,
    doc,
  );
  const rev = estimate.revision > 1 ? `rev ${estimate.revision}` : null;
  return { bytes, filename: browser.pdfFileName(`Presupuesto ${estimate.number}`, rev, estimate.status === 'draft' ? 'BORRADOR' : null, project.title) };
}

export async function download(pdf: GeneratedPdf): Promise<void> {
  const { downloadPdf } = await import('@/documents/browser');
  downloadPdf(pdf.bytes, pdf.filename);
}
