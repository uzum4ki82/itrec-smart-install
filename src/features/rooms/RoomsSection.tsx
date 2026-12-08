import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { parseLength } from '@/domain/units/length';
import { MAX_WALLS_PER_ROOM } from '@/domain/projects/walls';
import { useData } from '@/data/DataProvider';
import type { RoomType } from '@/data/model';
import { createRoom } from '@/data/repositories/rooms';
import { useLiveQuery } from '@/data/useLiveQuery';
import { labelOf, ROOM_TYPES } from '@/features/projects/labels';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Page';
import { SelectField } from '@/ui/SelectField';
import { TextField } from '@/ui/TextField';

/** Habitaciones del proyecto con el estado de medición de sus paredes. */
export function RoomsSection({ projectId }: { readonly projectId: string }) {
  const { db } = useData();
  const [adding, setAdding] = useState(false);
  const rooms = useLiveQuery(async () => {
    const list = (await db.rooms.where('project_id').equals(projectId).toArray()).sort((a, b) => a.order_index - b.order_index);
    const walls = await db.walls.where('room_id').anyOf(list.map((r) => r.id)).toArray();
    return list.map((room) => {
      const own = walls.filter((w) => w.room_id === room.id);
      return { room, walls: own.length, measured: own.filter((w) => w.length_mm !== null && w.height_mm !== null).length };
    });
  }, [db, projectId]);

  return (
    <Card title="Habitaciones" actions={!adding && <Button onClick={() => setAdding(true)}>Añadir habitación</Button>}>
      {adding && <NewRoomForm projectId={projectId} onDone={() => setAdding(false)} />}
      {rooms && rooms.length === 0 && !adding && <p className="text-sm text-itrec-ink-soft">Añade las estancias donde se va a trabajar. Cada una se crea con sus paredes A, B, C…</p>}
      {rooms && rooms.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2" aria-label="Lista de habitaciones">
          {rooms.map(({ room, walls, measured }) => (
            <li key={room.id}>
              <Link
                to={`/proyectos/${projectId}/habitaciones/${room.id}`}
                className="flex min-h-16 flex-wrap items-center justify-between gap-2 rounded-lg border border-itrec-border px-4 py-3 hover:border-itrec-electric"
              >
                <span>
                  <span className="font-semibold">{room.name}</span>
                  <span className="text-sm text-itrec-ink-soft"> · {labelOf(ROOM_TYPES, room.room_type)}</span>
                </span>
                <span className={`text-sm font-medium ${walls > 0 && measured === walls ? 'text-state-ok' : 'text-itrec-ink-soft'}`}>
                  {walls === 0 ? 'Sin paredes' : `${measured} de ${walls} paredes medidas`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function NewRoomForm({ projectId, onDone }: { readonly projectId: string; readonly onDone: () => void }) {
  const ctx = useData();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [roomType, setRoomType] = useState<RoomType>('salon');
  const [height, setHeight] = useState('');
  const [wallCount, setWallCount] = useState('4');
  const [errors, setErrors] = useState<{ name?: string; height?: string; walls?: string }>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Escribe el nombre de la habitación.';
    const parsedHeight = parseLength(height);
    if (!parsedHeight.ok) next.height = parsedHeight.message;
    const count = Number(wallCount);
    if (!Number.isInteger(count) || count < 0 || count > MAX_WALLS_PER_ROOM) next.walls = `Entre 0 y ${MAX_WALLS_PER_ROOM} paredes.`;
    setErrors(next);
    if (Object.keys(next).length > 0 || !parsedHeight.ok) return;
    setBusy(true);
    try {
      const room = await createRoom(ctx, { projectId, name, roomType, ceilingHeightMm: parsedHeight.mm, wallCount: count });
      onDone();
      void navigate(`/proyectos/${projectId}/habitaciones/${room.id}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className="mb-4 grid gap-4 rounded-lg border border-itrec-border bg-itrec-muted p-4 sm:grid-cols-2">
      <TextField label="Nombre" autoFocus autoComplete="off" value={name} error={errors.name} hint="Por ejemplo: Dormitorio principal" onChange={(e) => setName(e.target.value)} />
      <SelectField<RoomType>
        label="Tipo"
        value={roomType}
        options={ROOM_TYPES}
        onChange={(value) => {
          setRoomType(value);
          if (!name.trim()) setName(labelOf(ROOM_TYPES, value));
        }}
      />
      <TextField label="Altura del techo (cm)" inputMode="decimal" autoComplete="off" value={height} error={errors.height} hint="Opcional. Acepta 250, 2,5 m o 2500 mm" onChange={(e) => setHeight(e.target.value)} />
      <TextField label="Número de paredes" inputMode="numeric" autoComplete="off" value={wallCount} error={errors.walls} onChange={(e) => setWallCount(e.target.value)} />
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" loading={busy}>
          Crear habitación
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
