import type { EstimateStatus } from '@/data/model';

export const ESTIMATE_STATUS: Record<EstimateStatus, { label: string; tone: string }> = {
  draft: { label: 'Borrador', tone: 'bg-itrec-muted text-itrec-ink' },
  issued: { label: 'Emitido', tone: 'bg-itrec-electric/10 text-itrec-electric-700' },
  accepted: { label: 'Aceptado', tone: 'bg-green-100 text-green-800' },
  rejected: { label: 'Rechazado', tone: 'bg-red-100 text-red-800' },
  superseded: { label: 'Sustituido', tone: 'bg-itrec-muted text-itrec-ink-soft' },
};

export function StatusBadge({ status }: { readonly status: EstimateStatus }) {
  const s = ESTIMATE_STATUS[status];
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.tone}`}>{s.label}</span>;
}
