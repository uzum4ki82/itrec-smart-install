# Proveedor de IA para el análisis de fotos: comparación y coste

Precios oficiales del 2026-12-08, en USD por millón de tokens (entrada / salida): [Claude](https://platform.claude.com/docs/en/about-claude/pricing) y [OpenAI](https://developers.openai.com/api/docs/pricing).

**Consumo estimado por análisis.** Imagen de trabajo de 2048 px: unos 2.500–4.200 tokens. Prompt y contexto: unos 1.500. Total de entrada: unos 5.700. Salida JSON más razonamiento: unos 3.000 tokens como máximo. Es una estimación: el coste real queda registrado en `ai_analyses` (tokens de entrada y salida).

| Modelo | Precio (entrada / salida) | Coste por análisis | 100 análisis al mes | Máximo con el límite (20/día, unos 600 al mes) |
| --- | --- | --- | --- | --- |
| **Claude Haiku 5.5** | 0,10 / 0,50 | ≈ 0,002 $ | ≈ 0,20 $ | ≈ 1,20 $ |
| OpenAI gpt-6-luna | 0,10 / 0,50 | ≈ 0,002 $ (*) | ≈ 0,20 $ | ≈ 1,20 $ |
| OpenAI gpt-5.6-luna | 0,20 / 1,20 | ≈ 0,005 $ (*) | ≈ 0,50 $ | ≈ 3 $ |
| Claude Sonnet 5.5 | 2 / 10 | ≈ 0,04 $ | ≈ 4 $ | ≈ 25 $ |
| OpenAI gpt-6.2-sol | 2 / 10 | ≈ 0,04 $ (*) | ≈ 4 $ | ≈ 25 $ |
| Claude Opus 5.5 | 4 / 20 | ≈ 0,08 $ | ≈ 8 $ | ≈ 50 $ |

(*) OpenAI cuenta los tokens de imagen de otra forma; el orden de magnitud es el mismo.

**Recomendación: Claude Haiku 5.5.**
- Es el más barato junto con gpt-6-luna.
- El adaptador de Claude ya está hecho, con salida estructurada validada. OpenAI exigiría otro adaptador y otra dependencia.
- Si en las pruebas con fotos reales detecta mal, se cambia a Claude Sonnet 5.5 con el secreto `AI_MODEL`, sin tocar código.
- La IA solo propone. Las medidas las calcula la geometría y el instalador valida, así que un modelo pequeño es suficiente para empezar.

**Para activarlo (necesita la aprobación de ITREC):**
1. Cuenta en platform.claude.com. No hay plan gratuito y la compra mínima de crédito es de 5 $.
2. Crear una clave API.
3. Guardarla en Supabase → Edge Functions → Secrets, junto con `AI_PROVIDER=anthropic` y `AI_MODEL=claude-haiku-5-5`. La clave nunca va en la app.
4. Desplegar `analyze-photo` y probar con 10–20 fotos reales (coste inferior a 0,10 $).
