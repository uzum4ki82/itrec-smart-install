import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { formatLength } from '@/domain/units/length';
import { useData } from '@/data/DataProvider';
import type { PhotoRow } from '@/data/model';
import { addPhoto } from '@/data/repositories/photos';
import { useLiveQuery } from '@/data/useLiveQuery';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { QUALITY } from './labels';
import { usePhotoUrl } from './usePhotoUrl';

export function WallPhotosScreen() {
  const { projectId = '', roomId = '', wallId = '' } = useParams();
  const ctx = useData();
  const navigate = useNavigate();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = useLiveQuery(async () => {
    const wall = await ctx.db.walls.get(wallId);
    const room = await ctx.db.rooms.get(roomId);
    const photos = (await ctx.db.photos.where('wall_id').equals(wallId).toArray()).sort((a, b) => a.created_at.localeCompare(b.created_at));
    return { wall: wall ?? null, room: room ?? null, photos };
  }, [ctx.db, wallId, roomId]);

  const back = { to: `/proyectos/${projectId}/habitaciones/${roomId}`, label: data?.room?.name ?? 'Habitación' };
  if (data === undefined) return <LoadingRows />;
  if (!data.wall) {
    return (
      <Page title="Pared no encontrada" back={back}>
        <EmptyState title="Esta pared no existe o se eliminó en otro dispositivo." />
      </Page>
    );
  }
  const wall = data.wall;

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    // La lista es «viva»: se vacía al limpiar el input, así que se copia antes.
    const list = Array.from(files);
    setError(null);
    setBusy(true);
    let last: PhotoRow | null = null;
    for (const file of list) {
      const result = await addPhoto(ctx, { wallId, projectId, file });
      if (!result.ok) {
        setError(`${file.name}: ${result.message}`);
        break;
      }
      last = result.photo;
    }
    setBusy(false);
    if (camera.current) camera.current.value = '';
    if (gallery.current) gallery.current.value = '';
    if (last && list.length === 1) void navigate(`fotos/${last.id}`);
  }

  return (
    <Page
      title={`Pared ${wall.label}`}
      subtitle={`${data.room?.name ?? ''} · ${wall.length_mm ? `${formatLength(wall.length_mm)} cm` : 'longitud sin medir'} × ${wall.height_mm ? `${formatLength(wall.height_mm)} cm` : 'altura sin medir'}`}
      back={back}
    >
      <Card title="Añadir fotos">
        <p className="mb-4 text-sm text-itrec-ink-soft">
          Haz la foto lo más de frente posible, con la pared entera o una referencia de medidas conocidas (una puerta, por ejemplo) bien visible. El original se guarda sin modificar.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button loading={busy} onClick={() => camera.current?.click()}>
            Hacer foto
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => gallery.current?.click()}>
            Importar fotos
          </Button>
        </div>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Hacer foto con la cámara" onChange={(e) => void onFiles(e.target.files)} />
        <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple className="hidden" aria-label="Importar fotos" onChange={(e) => void onFiles(e.target.files)} />
        {error && (
          <div className="mt-3">
            <Alert tone="error">{error}</Alert>
          </div>
        )}
      </Card>

      <Card title="Fotos de la pared">
        {data.photos.length === 0 ? (
          <p className="text-sm text-itrec-ink-soft">Todavía no hay fotos de esta pared.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Fotos de la pared">
            {data.photos.map((photo, i) => (
              <li key={photo.id}>
                <PhotoThumb photo={photo} index={i + 1} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Page>
  );
}

function PhotoThumb({ photo, index }: { readonly photo: PhotoRow; readonly index: number }) {
  const url = usePhotoUrl(photo);
  const quality = QUALITY[photo.calibration_quality];
  return (
    <Link to={`fotos/${photo.id}`} className="flex flex-col overflow-hidden rounded-lg border border-itrec-border bg-itrec-surface hover:border-itrec-electric">
      <div className="aspect-[4/3] bg-itrec-muted">
        {url.status === 'ready' ? (
          <img src={url.url} alt={`Foto ${index}`} className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center p-2 text-center text-xs text-itrec-ink-soft">{url.status === 'loading' ? 'Cargando…' : 'Sin copia local'}</div>
        )}
      </div>
      <span className="px-3 py-2 text-sm">
        <span className="font-semibold">Foto {index}</span>
        <span className={`block text-xs font-medium ${quality.tone}`}>{quality.label}</span>
      </span>
    </Link>
  );
}
