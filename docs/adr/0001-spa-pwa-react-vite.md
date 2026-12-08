# ADR 0001 · SPA PWA con React 19 y Vite 8

**Contexto.** La app debe funcionar en Android (instalable), Windows y tablets, con conexión intermitente, y poder empaquetarse con Capacitor más adelante.

**Decisión.** SPA estática con React 19, Vite 8, React Router 8 y vite-plugin-pwa 2 (Workbox). Sin SSR.

**Consecuencias.** Se aloja como ficheros estáticos; no hay servidor propio que mantener. Capacitor puede envolver el mismo `dist/`. Next.js se descartó porque su servidor no aporta valor aquí.
