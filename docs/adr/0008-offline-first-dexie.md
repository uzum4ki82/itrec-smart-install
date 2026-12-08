# ADR 0008 · Offline-first con Dexie y cola de sincronización

**Contexto.** En obra la conexión es intermitente; localStorage no admite fotos ni volumen.

**Decisión.** Guardar primero en IndexedDB (Dexie) y enviar a Supabase mediante una cola ordenada. Cada fila tiene `version`, que la base incrementa en cada modificación; si el servidor tiene una versión más nueva, el conflicto se muestra al usuario. El service worker no cachea datos de Supabase.

**Consecuencias.** Se implementa en la FASE 3. Necesita pruebas específicas de reconexión y conflicto.
