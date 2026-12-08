import { useState } from 'react';
import { invert, type Mat3 } from '@/domain/geometry/homography';
import { proposalsFromAnalysis } from '@/domain/ai/proposals';
import type { RoomLayout } from '@/domain/installation/roomLayout';
import { useData } from '@/data/DataProvider';
import type { ElementRow, PhotoRow } from '@/data/model';
import { addProposals, deleteElement, restoreRow } from '@/data/repositories/installation';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Page';
import type { Command } from './history';

interface Findings {
  readonly added: number;
  readonly outside: number;
  readonly questions: readonly string[];
  readonly limitations: readonly string[];
}

/**
 * Análisis de la foto con IA. Lo que devuelve son propuestas: se dibujan en morado,
 * no cuentan en mediciones y el instalador las acepta o rechaza una a una o todas juntas.
 */
export function AiPanel({
  photo,
  layout,
  roomId,
  pending,
  run,
  onReviewAll,
}: {
  readonly photo: PhotoRow;
  readonly layout: RoomLayout;
  readonly roomId: string;
  readonly pending: readonly ElementRow[];
  readonly run: (cmd: Command) => Promise<void>;
  readonly onReviewAll: (status: 'accepted' | 'rejected') => void;
}) {
  const ctx = useData();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'warning' | 'error'; text: string } | null>(null);
  const [findings, setFindings] = useState<Findings | null>(null);
  const wall = layout.walls.find((w) => w.id === photo.wall_id);
  const calibrated = photo.homography && (photo.calibration_quality === 'good' || photo.calibration_quality === 'review');

  async function analyze() {
    if (!wall || !photo.homography) return;
    setBusy(true);
    setMessage(null);
    try {
      // La foto tiene que estar en el servidor para que la IA la vea.
      await ctx.engine.sync();
      const waiting = await ctx.db.outbox.where('[table+rowId]').equals(['photos', photo.id]).count();
      if (waiting > 0) {
        setMessage({ tone: 'warning', text: 'La foto aún no se ha subido. Conéctate y vuelve a intentarlo.' });
        return;
      }
      const result = await ctx.ai.analyzePhoto(photo.id);
      if (result.kind === 'not_configured') {
        setMessage({ tone: 'info', text: 'El análisis con IA todavía no está activado en este servidor. Puedes dibujar los elementos a mano.' });
        return;
      }
      if (result.kind === 'offline') {
        setMessage({ tone: 'warning', text: 'Sin conexión: el análisis con IA necesita red.' });
        return;
      }
      if (result.kind === 'error') {
        setMessage({ tone: 'error', text: result.message });
        return;
      }
      if (result.kind === 'invalid') {
        setMessage({ tone: 'error', text: 'La IA devolvió una respuesta que no cumple el formato esperado, así que no se ha usado. Queda registrada para revisarla.' });
        return;
      }
      const inverse = invert(photo.homography as unknown as Mat3);
      if (!inverse) return;
      const set = proposalsFromAnalysis(result.analysis, { width_px: photo.width_px, height_px: photo.height_px, inverse }, { length: wall.length, height: wall.height });
      let rows: ElementRow[] = [];
      await run({
        label: 'Propuestas de la IA',
        async redo() {
          if (rows.length === 0) rows = await addProposals(ctx, { roomId, wallId: wall.id, analysisId: result.analysisId, proposals: set.proposals });
          else for (const r of rows) await restoreRow(ctx, 'elements', r);
        },
        async undo() {
          for (const r of rows) if (await ctx.db.elements.get(r.id)) await deleteElement(ctx, r.id);
        },
      });
      setFindings({ added: set.proposals.length, outside: set.outside, questions: set.questions, limitations: set.limitations });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Análisis con IA">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-itrec-ink-soft">
          La IA propone; tú validas. Las propuestas salen en morado, con su confianza, y no cuentan en mediciones ni presupuestos hasta que las aceptes.
        </p>
        {!calibrated && <Alert tone="warning">Calibra esta foto (calidad buena o revisar) para poder situar las propuestas en la pared.</Alert>}
        <Button onClick={() => void analyze()} loading={busy} disabled={!calibrated}>
          Analizar foto con IA
        </Button>
        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        {findings && (
          <div className="flex flex-col gap-2 text-sm" aria-label="Resultado del análisis">
            <p>
              {findings.added} {findings.added === 1 ? 'propuesta' : 'propuestas'}
              {findings.outside > 0 && ` · ${findings.outside} fuera de la pared calibrada (descartadas)`}
            </p>
            {findings.questions.length > 0 && (
              <div>
                <strong>Datos que faltan:</strong>
                <ul className="ml-5 list-disc">
                  {findings.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
            {findings.limitations.length > 0 && (
              <div>
                <strong>Lo que la foto no permite saber:</strong>
                <ul className="ml-5 list-disc">
                  {findings.limitations.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        {pending.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => onReviewAll('accepted')}>
              Aceptar las {pending.length} propuestas
            </Button>
            <Button variant="ghost" onClick={() => onReviewAll('rejected')}>
              Rechazarlas
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
