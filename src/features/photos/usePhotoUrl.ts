import { useEffect, useState } from 'react';
import { useData } from '@/data/DataProvider';
import type { PhotoRow } from '@/data/model';

export type PhotoUrlState = { readonly status: 'loading' } | { readonly status: 'ready'; readonly url: string } | { readonly status: 'unavailable'; readonly message: string };

/**
 * URL local de la copia de trabajo de una foto. Si no está en el dispositivo
 * (foto hecha en otro equipo), se descarga del almacenamiento privado y se guarda.
 */
export function usePhotoUrl(photo: Pick<PhotoRow, 'id' | 'storage_path_derived'> | null | undefined): PhotoUrlState {
  const { db, remote } = useData();
  const [state, setState] = useState<PhotoUrlState>({ status: 'loading' });
  const path = photo?.storage_path_derived ?? null;
  const rowId = photo?.id ?? null;

  useEffect(() => {
    if (!path || !rowId) return;
    let url: string | null = null;
    let active = true;
    void (async () => {
      let file = await db.files.get(path);
      if (!file) {
        const result = await remote.download('photos-derived', path);
        if (result.kind !== 'ok') {
          if (active) setState({ status: 'unavailable', message: 'La foto aún no está en este dispositivo y no hay conexión para descargarla.' });
          return;
        }
        file = { path, bucket: 'photos-derived', rowId, blob: result.value, contentType: result.value.type || 'image/jpeg', uploaded: true };
        await db.files.put(file);
      }
      if (!active) return;
      url = URL.createObjectURL(file.blob);
      setState({ status: 'ready', url });
    })();
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [db, remote, path, rowId]);

  return path ? state : { status: 'unavailable', message: 'Esta foto no tiene copia de trabajo.' };
}
