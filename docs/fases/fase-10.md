# FASE 10 · Documentos PDF

**Objetivo.** Generar con la identidad de ITREC: presupuesto, mediciones, listado de materiales, planos (planta y alzados a escala) con fotografías anotadas, e informe del proyecto.

**Dependencias.** Mediciones (FASE 8), presupuestos y totales (FASE 9), calibración (FASE 4), vistas del editor (FASE 5), datos de empresa en Ajustes. ADR 0013.

**Riesgos.**
- Dependencias pesadas o de pago. Mitigación: escritor PDF propio sin dependencias (ADR 0013).
- Documento que contradice la app. Mitigación: los PDF no calculan; reutilizan mediciones, totales y proyecciones del editor, y las pruebas comparan importes.
- Propuestas de IA presentadas como diseño. Mitigación: solo se incluye lo aceptado; si hay propuestas sin revisar, el plano lo dice.
- Afirmar cumplimiento normativo. Mitigación: aviso en el pie de cada página y apartado de normativa en el informe con el alcance real de las comprobaciones.
- Fotos que no están en el dispositivo. Mitigación: se descargan del almacenamiento privado; sin conexión el documento sale con un hueco que lo indica.

## Qué se ha hecho

- `src/documents/pdf/`: escritor PDF (texto WinAnsi con «€» y tildes, formas, JPEG) y métricas de Helvetica.
- `src/documents/layout.ts`: cabecera con logotipo y datos de empresa, títulos, tablas con salto de página, pie con aviso y número de página.
- `src/documents/drawings.ts`: planta, alzados desarrollados y foto anotada (homografía pared → foto), con barra de 1 m y escala aproximada.
- `src/documents/builders.ts`: presupuesto (borrador marcado como «BORRADOR · sin validez comercial»), mediciones (geométrica, reserva, instalada, desperdicio, compra y avisos), listado de materiales (del último presupuesto vigente con códigos del catálogo o, si no hay, de las mediciones), planos y fotos, e informe (datos, habitaciones, circuitos, resumen de mediciones, presupuestos, normativa y planos).
- `src/data/repositories/documents.ts`: reúne los datos del dispositivo.
- Interfaz: tarjeta «Documentos PDF» en la ficha del proyecto, botón «Descargar PDF» en cada presupuesto y pantalla `/documentos` con selector de proyecto. Todo se genera en el dispositivo, también sin conexión.

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Fotografía anotada, plano 2D, materiales, mediciones, presupuesto e informe | Cumplido |
| Identidad visual ITREC | Cumplido (logotipo, azul corporativo y acento eléctrico) |
| Importes iguales a los de la app | Cumplido (unitaria y E2E: 152,94 € en pantalla y en el PDF) |
| Solo lo validado por el instalador | Cumplido (propuestas fuera y contadas) |
| Sin afirmar cumplimiento del REBT | Cumplido (aviso en cada página) |
| PDF válido | Cumplido (`pdfinfo`/`pdftotext`, tabla xref comprobada en pruebas) |

## Pruebas

- Unitarias: escritor (codificación, métricas, ajuste de línea, JPEG, xref), los cinco documentos y nombres de archivo. Total: 157.
- E2E: PDF del presupuesto emitido con el total; planos con foto calibrada e informe desde la ficha; pantalla `/documentos`. Total: 60 (2 omitidas, que necesitan Supabase real).
- Revisión visual de las páginas renderizadas.

## Limitaciones

- Solo Helvetica: caracteres fuera de WinAnsi (p. ej. «≤») salen como «?»; los textos de la app los evitan.
- Los PDF no se guardan en Storage ni se firman; se descargan al dispositivo.
- La escala de los planos es aproximada (se ajusta al papel); la barra de 1 m da la referencia.
