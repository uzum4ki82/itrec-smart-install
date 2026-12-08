# ADR 0013 · Generador PDF propio, sin dependencias

**Contexto.** La FASE 10 necesita presupuesto, mediciones, listado de materiales, planos con fotos anotadas e informe en PDF, con la identidad de ITREC, generados en el dispositivo (también sin conexión). El stack propuesto citaba `@react-pdf/renderer`, pero añadir dependencias está restringido (regla 6 y bloqueo previo del clasificador) y esa librería pesa más de 1 MB sin comprimir.

**Alternativas.**
| Opción | Ventajas | Inconvenientes |
| --- | --- | --- |
| `@react-pdf/renderer` | Maquetación tipo flexbox | Dependencia grande, fuentes a descargar, nueva aprobación |
| `jsPDF` / `pdf-lib` | Maduras | Dependencia nueva; `jsPDF` arrastra más código del necesario |
| Imprimir HTML del navegador | Cero código | Resultado distinto en cada navegador y en Android; sin control de saltos ni pie |
| **Escritor propio** (elegida) | Cero dependencias, ~300 líneas, determinista y probado | Solo Helvetica (WinAnsi) y JPEG; maquetación sencilla a mano |

**Decisión.**
- `src/documents/pdf/writer.ts` escribe PDF 1.4 sin comprimir: texto con Helvetica y Helvetica-Bold (fuentes estándar, no se incrustan) en codificación WinAnsi (castellano y «€» completos; lo que no existe sale como «?»), rectángulos, líneas, círculos e imágenes JPEG (DCTDecode). Las anchuras de letra (`metrics.ts`) salen de Liberation Sans, métricamente idéntica a Helvetica, para partir líneas y alinear a la derecha.
- `layout.ts` maqueta (cabecera azul con logotipo y datos de empresa, pie con aviso REBT y «Página x de n», tablas que saltan de página). `drawings.ts` dibuja planta, alzados y foto anotada con las mismas proyecciones que el editor (ADR 0012).
- `builders.ts` son funciones puras: reciben datos y devuelven bytes. No calculan cantidades ni importes nuevos: usan las mediciones (FASE 8) y los totales (FASE 9).
- El logotipo PNG se convierte a JPEG sobre el azul corporativo en el navegador; las fotos no JPEG se recodifican.
- Los nombres de archivo van sin tildes: Chromium descarta el nombre de una descarga `blob:` que no sea ASCII.

**Consecuencias.** Los documentos se generan sin red y sin coste. Si más adelante se necesitan otras tipografías o compresión, se puede cambiar el escritor sin tocar los constructores. Los PDF no van firmados ni se suben a Storage (tabla `documents` sin usar todavía).
