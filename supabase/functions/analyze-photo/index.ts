// Edge Function analyze-photo: analiza una foto calibrada con el proveedor de visión configurado.
// Todas las lecturas y escrituras se hacen con el usuario que llama (RLS): nunca con service_role.
import { createClient } from '@supabase/supabase-js';
import { parsePhotoAnalysis, PROMPT_VERSION } from '../_shared/photoAnalysis.ts';
import { anthropicProvider } from './providers/anthropic.ts';
import type { VisionProvider } from './providers/types.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

function provider(): VisionProvider | null {
  const name = Deno.env.get('AI_PROVIDER');
  if (name === 'anthropic') {
    const key = Deno.env.get('ANTHROPIC_API_KEY');
    return key ? anthropicProvider(key, Deno.env.get('AI_MODEL') ?? 'claude-haiku-5-5') : null;
  }
  return null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { code: 'method_not_allowed' });
  const auth = req.headers.get('Authorization');
  if (!auth) return reply(401, { code: 'unauthorized' });

  const vision = provider();
  if (!vision) return reply(503, { code: 'provider_not_configured', message: 'El análisis con IA no está activado.' });

  const body = (await req.json().catch(() => null)) as { photo_id?: unknown } | null;
  const photoId = typeof body?.photo_id === 'string' && UUID.test(body.photo_id) ? body.photo_id : null;
  if (!photoId) return reply(400, { code: 'bad_request', message: 'Falta photo_id.' });

  const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: auth } } });
  const { data: user } = await db.auth.getUser(auth.replace(/^Bearer /, ''));
  if (!user.user) return reply(401, { code: 'unauthorized' });

  // Límite diario por usuario para controlar el coste.
  const limit = Number(Deno.env.get('AI_DAILY_LIMIT') ?? '20');
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db.from('ai_analyses').select('id', { count: 'exact', head: true }).gte('created_at', since);
  if ((count ?? 0) >= limit) return reply(429, { code: 'daily_limit', message: `Has alcanzado el límite de ${limit} análisis en 24 horas.` });

  const { data: photo } = await db.from('photos').select('id, wall_id, storage_path_derived, homography, calibration_quality').eq('id', photoId).maybeSingle();
  if (!photo) return reply(404, { code: 'not_found', message: 'La foto no existe o aún no se ha sincronizado.' });
  if (!photo.homography || !['good', 'review'].includes(photo.calibration_quality)) {
    return reply(409, { code: 'not_calibrated', message: 'Calibra la foto antes de analizarla: sin calibración no se pueden situar las propuestas.' });
  }
  const { data: wall } = await db.from('walls').select('label, length_mm, height_mm, room_id').eq('id', photo.wall_id).single();
  const { data: room } = await db.from('rooms').select('room_type').eq('id', wall?.room_id ?? '').maybeSingle();
  if (!photo.storage_path_derived) return reply(409, { code: 'no_image', message: 'La foto no tiene copia de trabajo.' });
  const file = await db.storage.from('photos-derived').download(photo.storage_path_derived);
  if (file.error || !file.data) return reply(409, { code: 'no_image', message: 'La foto aún no se ha subido.' });
  if (file.data.size > MAX_IMAGE_BYTES) return reply(413, { code: 'too_large', message: 'La imagen es demasiado grande para analizarla.' });

  let result;
  try {
    result = await vision.analyze({
      imageBase64: toBase64(new Uint8Array(await file.data.arrayBuffer())),
      mediaType: 'image/jpeg',
      context: { wallLabel: wall?.label ?? '?', wallLengthMm: wall?.length_mm ?? null, wallHeightMm: wall?.height_mm ?? null, roomType: room?.room_type ?? 'otra' },
    });
  } catch (cause) {
    console.error('analyze-photo provider error', cause);
    return reply(502, { code: 'provider_error', message: 'El servicio de IA no respondió. Inténtalo más tarde.' });
  }

  const parsed = result.failure ? null : parsePhotoAnalysis(result.candidate);
  const valid = parsed?.ok === true;
  const errors = result.failure ? [result.failure] : parsed && !parsed.ok ? parsed.errors : null;
  const { data: saved, error } = await db
    .from('ai_analyses')
    .insert({
      photo_id: photoId,
      provider: vision.name,
      model: vision.model,
      prompt_version: PROMPT_VERSION,
      raw_response: result.raw,
      parsed: valid ? parsed.value : null,
      valid,
      validation_errors: errors,
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
    })
    .select('id')
    .single();
  if (error || !saved) return reply(500, { code: 'save_failed', message: 'No se pudo guardar el análisis.' });
  return reply(200, { analysis_id: saved.id, valid, analysis: valid ? parsed.value : null, errors });
});
