import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/data/supabase/database.types';
import { parsePhotoAnalysis, type PhotoAnalysis } from '../../../supabase/functions/_shared/photoAnalysis';

export type AnalyzeResult =
  | { readonly kind: 'ok'; readonly analysisId: string; readonly analysis: PhotoAnalysis }
  | { readonly kind: 'invalid'; readonly analysisId: string; readonly errors: readonly string[] }
  | { readonly kind: 'not_configured' }
  | { readonly kind: 'offline' }
  | { readonly kind: 'error'; readonly message: string };

/** Acceso a la IA desde el cliente: siempre a través de la Edge Function (sin claves en el navegador). */
export interface AiGateway {
  analyzePhoto(photoId: string): Promise<AnalyzeResult>;
}

export function createSupabaseAiGateway(client: SupabaseClient<Database>, baseUrl: string, apiKey: string): AiGateway {
  return {
    async analyzePhoto(photoId) {
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return { kind: 'error', message: 'Tu sesión ha caducado. Vuelve a entrar.' };
      let res: Response;
      try {
        res = await fetch(`${baseUrl}/functions/v1/analyze-photo`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, apikey: apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ photo_id: photoId }),
        });
      } catch {
        return { kind: 'offline' };
      }
      const body = (await res.json().catch(() => null)) as { code?: string; message?: string; analysis_id?: string; valid?: boolean; analysis?: unknown; errors?: string[] } | null;
      if (res.status === 503 && body?.code === 'provider_not_configured') return { kind: 'not_configured' };
      if (res.status === 404 && !body?.code) return { kind: 'not_configured' }; // función sin desplegar
      if (!res.ok || !body?.analysis_id) return { kind: 'error', message: body?.message ?? `El análisis falló (${res.status}).` };
      if (!body.valid) return { kind: 'invalid', analysisId: body.analysis_id, errors: body.errors ?? [] };
      // Se vuelve a validar en el cliente: nada sin validar entra en el diseño.
      const parsed = parsePhotoAnalysis(body.analysis);
      return parsed.ok ? { kind: 'ok', analysisId: body.analysis_id, analysis: parsed.value } : { kind: 'invalid', analysisId: body.analysis_id, errors: parsed.errors };
    },
  };
}
