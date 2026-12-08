# Parámetros de diseño y su base normativa

Revisión del 2026-12-08 contra el REBT (Real Decreto 842/2002) y sus ITC. No se ha encontrado ningún reglamento que lo sustituya ni modificaciones de la ITC-BT-20 o de la ITC-BT-21 en esta fecha. Fuente consultada: texto de la ITC-BT-21 (BOE-A-2002-18099 consolidado) y la Guía técnica de aplicación del Ministerio.

Leyenda: **Obligación** = el texto usa «no será», «no estarán» o «deberán». **Recomendación** = el texto usa «es conveniente». **Parámetro de la herramienta** = el REBT no fija valor; es buena práctica configurable y la app no lo presenta como norma.

| Parámetro en la app | Valor | Base | Tipo | Qué hace la app |
| --- | --- | --- | --- | --- |
| Curvas entre registros | máx. 3 | ITC-BT-21, 2.1: «El número de curvas en ángulo situadas entre dos registros consecutivos no será superior a 3» | Obligación | Aviso en el editor, en las alternativas y en mediciones. Cuenta vértices y esquinas que dobla el tubo (no canaleta) |
| Distancia entre registros en tramo recto | máx. 15 m | ITC-BT-21, 2.1: registros que «en tramos rectos no estarán separados entre sí más de 15 metros» | Obligación | Aviso si un tubo mide más de 15 m |
| Horizontales empotradas | ≤ 50 cm de suelo o techo | ITC-BT-21, 2.3: «es conveniente disponer los recorridos horizontales a 50 centímetros como máximo, de suelo o techos» | Recomendación | Aviso informativo. Las bandas superior e inferior se colocan a 30 cm y nunca a más de 50 cm |
| Verticales empotradas | ≤ 20 cm de esquinas | ITC-BT-21, 2.3 (misma frase) | Recomendación | Documentado. No se avisa en las bajadas a mecanismos, que por naturaleza van a media pared |
| Roza en pared o techo estructural | bloqueada | ITC-BT-21, 2.3: las rozas «no pondrán en peligro la seguridad de las paredes o techos» | Obligación (criterio de la app: bloquear si está marcada como estructural) | Bloquea; si no se sabe, avisa de inspeccionar |
| Tubo empotrado por techo sin falso techo | bloqueado | ITC-BT-21, 2.3 (misma frase) y prohibición de tubos de plantas inferiores entre forjado y revestimiento | Criterio de la app | Bloquea sin revisión técnica |
| Diámetro exterior mínimo del tubo | Tabla 2 (superficie) y tabla 5 (empotrado), 1,5–16 mm² y 1–5 conductores unipolares | ITC-BT-21, 1.2.1 y 1.2.2 | Obligación | Aviso en el editor (con el mínimo junto al diámetro) y en mediciones. Fuera de tabla (otras secciones, más de 5 conductores, canaleta) no se comprueba. Valores cotejados en dos transcripciones del REBT (normatia.com y rebt.studio); una tercera (plcmadrid.es, texto extraído por columnas) difiere en 4 y 6 mm² con 4–5 conductores. Pendiente cotejar con el PDF del BOE, que este entorno no puede descargar |
| Recubrimiento del tubo empotrado | ≥ 1 cm (0,5 cm en ángulos) | ITC-BT-21, 2.3 | Obligación de ejecución | Documentado (no es geometría del plano) |
| Cajas de registro y mecanismo | Ø o lado ≥ 60 mm; profundidad ≥ Ø tubo mayor + 50 %, mín. 40 mm | ITC-BT-21, 2.1 | Obligación de material | Pendiente de comprobar con el catálogo |
| Separación con otras instalaciones no eléctricas | ≥ 3 cm | ITC-BT-20, 2.1.1 | Obligación | Pendiente: la app aún no dibuja otras instalaciones |
| Reserva de cable por extremo | 20 cm | El REBT no lo fija | Parámetro de la herramienta | Se muestra separado como «reserva» |
| Holgura junto a puertas y ventanas | 60 cm | El REBT no lo fija | Parámetro de la herramienta | Solo pide revisar el trazado |
| Desperdicio | 0 % | No es normativo | Parámetro comercial | Se configura por material en el catálogo |
| Equivalencia de una curva para comparar material | 30 cm | No es normativo | Parámetro de comparación | Solo ordena alternativas; no compra nada |

Pendiente de incorporar con las tablas verificadas: diámetros mínimos de tubo según número y sección de conductores (ITC-BT-21, tablas 2 y 5), circuitos mínimos de vivienda y sus secciones (ITC-BT-25), intensidades admisibles y caídas de tensión (ITC-BT-19), volúmenes de baños (ITC-BT-27). Ninguna comprobación de la app certifica el cumplimiento del REBT.
