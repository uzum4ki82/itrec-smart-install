import { Link, useNavigate, useParams } from 'react-router';
import { formatLength, parseLength } from '@/domain/units/length';
import { MAX_WALLS_PER_ROOM } from '@/domain/projects/walls';
import { useData } from '@/data/DataProvider';
import type { RoomRow, RoomType, TriState, WallRow } from '@/data/model';
import { addWall, deleteRoom, deleteWall, updateRoom, updateWall } from '@/data/repositories/rooms';
import { useLiveQuery } from '@/data/useLiveQuery';
import { ROOM_TYPES, STRUCTURAL } from '@/features/projects/labels';
import { AutoSaveField, parsers, type Validation } from '@/features/shared/AutoSaveField';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { ConfirmAction } from '@/ui/ConfirmAction';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { SelectField } from '@/ui/SelectField';

const lengthParser = (text: string): Validation<number | null> => {
  const r = parseLength(text);
  return r.ok ? { ok: true, value: r.mm } : r;
};

const LENGTH_HINT = 'En cm. También 2,45 m o 2450 mm';

export function RoomScreen() {
  const { projectId = '', roomId = '' } = useParams();
  const { db } = useData();
  const data = useLiveQuery(async () => {
    const room = await db.rooms.get(roomId);
    const project = await db.projects.get(projectId);
    const walls = (await db.walls.where('room_id').equals(roomId).toArray()).sort((a, b) => a.order_index - b.order_index);
    return { room: room ?? null, project: project ?? null, walls };
  }, [db, roomId, projectId]);

  if (data === undefined) return <LoadingRows />;
  const back = { to: `/proyectos/${projectId}`, label: data.project ? data.project.title : 'Proyecto' };
  if (!data.room) {
    return (
      <Page title="Habitación no encontrada" back={back}>
        <EmptyState title="Esta habitación no existe o se eliminó en otro dispositivo." />
      </Page>
    );
  }
  return <Room room={data.room} walls={data.walls} back={back} />;
}

function Room({ room, walls, back }: { readonly room: RoomRow; readonly walls: readonly WallRow[]; readonly back: { to: string; label: string } }) {
  const ctx = useData();
  const navigate = useNavigate();
  const save = (patch: Partial<RoomRow>) => updateRoom(ctx, room.id, patch);

  return (
    <Page
      title={room.name}
      back={back}
      actions={
        <Link to="editor" className="inline-flex min-h-12 items-center rounded-lg bg-itrec-electric-700 px-5 font-semibold text-white hover:bg-itrec-navy-600">
          Abrir editor
        </Link>
      }
    >
      <Card title="Datos de la habitación">
        <div className="grid gap-4 sm:grid-cols-2">
          <AutoSaveField label="Nombre" text={room.name} parse={parsers.requiredText('Escribe el nombre de la habitación.')} onSave={(name) => save({ name })} />
          <SelectField<RoomType> label="Tipo" value={room.room_type} options={ROOM_TYPES} onChange={(room_type) => void save({ room_type })} />
          <AutoSaveField
            label="Altura del techo (cm)"
            inputMode="decimal"
            hint={LENGTH_HINT}
            text={formatLength(room.ceiling_height_mm)}
            parse={lengthParser}
            onSave={(ceiling_height_mm) => save({ ceiling_height_mm })}
          />
          <AutoSaveField label="Observaciones" multiline text={room.notes ?? ''} parse={parsers.optionalText} onSave={(notes) => save({ notes })} className="sm:col-span-2" />
        </div>
      </Card>

      <Card
        title="Paredes"
        actions={
          walls.length < MAX_WALLS_PER_ROOM && (
            <Button variant="secondary" onClick={() => void addWall(ctx, room.id)}>
              Añadir pared
            </Button>
          )
        }
      >
        <p className="mb-4 text-sm text-itrec-ink-soft">
          Medidas reales tomadas en obra (cinta o láser). Son la referencia de todas las mediciones posteriores: no se estiman a partir de fotos.
        </p>
        {walls.length === 0 ? (
          <p className="text-sm text-itrec-ink-soft">Esta habitación no tiene paredes. Añade al menos una.</p>
        ) : (
          <ul className="flex flex-col gap-3" aria-label="Lista de paredes">
            {walls.map((wall) => (
              <WallCard key={wall.id} wall={wall} />
            ))}
          </ul>
        )}
      </Card>

      <Card title="Eliminar habitación">
        <ConfirmAction
          label="Eliminar habitación"
          question={`¿Eliminar «${room.name}» y sus ${walls.length} paredes? No se puede deshacer, aunque las versiones guardadas del proyecto la conservan.`}
          confirmLabel={`Eliminar ${room.name}`}
          onConfirm={async () => {
            await deleteRoom(ctx, room.id);
            void navigate(back.to, { replace: true });
          }}
        />
      </Card>
    </Page>
  );
}

function WallCard({ wall }: { readonly wall: WallRow }) {
  const ctx = useData();
  const photoCount = useLiveQuery(() => ctx.db.photos.where('wall_id').equals(wall.id).count(), [ctx.db, wall.id]);
  const save = (patch: Partial<WallRow>) => updateWall(ctx, wall.id, patch);
  const measured = wall.length_mm !== null && wall.height_mm !== null;

  return (
    <li className="rounded-lg border border-itrec-border p-4" aria-label={`Pared ${wall.label}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Pared {wall.label}</h3>
        <span className="flex items-center gap-3">
          <span className={`text-sm font-medium ${measured ? 'text-state-ok' : 'text-itrec-ink-soft'}`}>{measured ? 'Medida' : 'Sin medir'}</span>
          <Link to={`paredes/${wall.id}`} className="inline-flex min-h-12 items-center rounded-lg border border-itrec-border px-4 text-sm font-semibold text-itrec-electric-700 hover:border-itrec-electric">
            Fotos{photoCount ? ` (${photoCount})` : ''}
          </Link>
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <AutoSaveField label="Longitud (cm)" inputMode="decimal" hint={LENGTH_HINT} text={formatLength(wall.length_mm)} parse={lengthParser} onSave={(length_mm) => save({ length_mm })} />
        <AutoSaveField label="Altura (cm)" inputMode="decimal" hint={LENGTH_HINT} text={formatLength(wall.height_mm)} parse={lengthParser} onSave={(height_mm) => save({ height_mm })} />
        <SelectField<TriState>
          label="¿Es estructural?"
          value={wall.structural}
          options={STRUCTURAL}
          onChange={(structural) => void save({ structural })}
          hint="Muro de carga, pilar o viga. Ante la duda, «No se sabe»."
        />
        <AutoSaveField label="Observaciones" multiline text={wall.notes ?? ''} parse={parsers.optionalText} onSave={(notes) => save({ notes })} className="sm:col-span-3" />
      </div>
      {wall.structural === 'yes' && (
        <div className="mt-3">
          <Alert tone="error">Pared estructural: no hagas rozas en ella sin una revisión técnica previa.</Alert>
        </div>
      )}
      <div className="mt-3">
        <ConfirmAction label="Eliminar pared" question={`¿Eliminar la pared ${wall.label}, sus medidas y sus fotos?`} confirmLabel={`Eliminar pared ${wall.label}`} onConfirm={() => deleteWall(ctx, wall.id)} />
      </div>
    </li>
  );
}
