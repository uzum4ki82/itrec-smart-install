# ADR 0009 · Identidad visual desde el logotipo y acceso por invitación

**Contexto.** Oscar facilitó el logotipo oficial de ITREC sin códigos de color. El acceso debe ser solo para personal autorizado.

**Decisión.**
- Colores extraídos del logotipo como media de sus píxeles: azul marino `#183250` y azul eléctrico `#148ACE` (aproximados). El azul eléctrico no alcanza 4,5:1 sobre blanco, así que para texto y botones se usa el derivado `#0E6BA3`; sobre azul marino se usa `#7CC3EE`.
- Acceso con correo y contraseña de Supabase Auth. Sin registro público: las cuentas se crean por invitación desde el panel de Supabase. Contraseña nueva mínima de 10 caracteres con letras y números.
- La recuperación de contraseña responde igual exista o no la cuenta, para no revelar qué correos están registrados.

**Consecuencias.** Si el manual de marca da otros valores, basta con cambiar los tokens de `src/index.css`; la prueba de contraste avisará si algún par deja de cumplir AA.
