import { useState } from 'react';
import { useData } from '@/data/DataProvider';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Page';
import { download, generateProjectPdf, PROJECT_DOCS, type ProjectDocKind } from './generate';

/** Descarga de los documentos PDF de un proyecto. Se generan en el dispositivo. */
export function DocumentsSection({ projectId }: { readonly projectId: string }) {
  const ctx = useData();
  const [busy, setBusy] = useState<ProjectDocKind | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  async function make(kind: ProjectDocKind) {
    setBusy(kind);
    setMessage(null);
    try {
      const pdf = await generateProjectPdf(ctx, projectId, kind);
      await download(pdf);
      setMessage({ tone: 'success', text: `Descargado: ${pdf.filename}` });
    } catch (cause) {
      setMessage({ tone: 'error', text: cause instanceof Error ? cause.message : 'No se pudo generar el documento. Vuelve a intentarlo.' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card title="Documentos PDF">
      <p className="mb-3 text-sm text-itrec-ink-soft">Con la identidad de ITREC y los datos de empresa de Ajustes. Solo incluyen lo aceptado; las propuestas sin revisar quedan fuera.</p>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <ul className="mt-2 flex flex-col gap-2" aria-label="Documentos del proyecto">
        {PROJECT_DOCS.map((d) => (
          <li key={d.kind} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-itrec-border px-4 py-3">
            <span className="min-w-0 flex-1">
              <strong className="block">{d.label}</strong>
              <span className="text-sm text-itrec-ink-soft">{d.hint}</span>
            </span>
            <Button variant="secondary" loading={busy === d.kind} disabled={busy !== null && busy !== d.kind} onClick={() => void make(d.kind)} aria-label={`Descargar ${d.label}`}>
              Descargar PDF
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
