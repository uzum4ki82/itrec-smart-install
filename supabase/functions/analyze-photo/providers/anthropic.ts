import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { buildPrompt, PhotoAnalysisSchema } from '../../_shared/photoAnalysis.ts';
import type { VisionProvider, VisionResult } from './types.ts';

/**
 * Adaptador para la API de Claude (Anthropic). NO ACTIVADO: solo se usa si se configuran
 * los secretos AI_PROVIDER=anthropic y ANTHROPIC_API_KEY en Supabase (decisión y coste de ITREC).
 * El modelo se puede cambiar con AI_MODEL sin tocar código.
 */
export function anthropicProvider(apiKey: string, model: string): VisionProvider {
  const client = new Anthropic({ apiKey });
  return {
    name: 'anthropic',
    model,
    async analyze({ imageBase64, mediaType, context }): Promise<VisionResult> {
      const response = await client.messages.parse({
        model,
        max_tokens: 16000,
        output_config: { effort: 'medium', format: zodOutputFormat(PhotoAnalysisSchema) },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } },
              { type: 'text', text: buildPrompt(context) },
            ],
          },
        ],
      });
      const failure =
        response.stop_reason === 'refusal' ? 'El modelo rechazó analizar la imagen.' : response.stop_reason === 'max_tokens' ? 'La respuesta se cortó por longitud.' : null;
      return {
        raw: response,
        candidate: failure ? null : response.parsed_output,
        failure,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      };
    },
  };
}
