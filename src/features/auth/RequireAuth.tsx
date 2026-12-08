import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from './AuthProvider';
import { FullScreenMessage } from './AuthLayout';

/** Protege las rutas de la aplicación: sin sesión se va a /acceso y se vuelve después a la ruta pedida. */
export function RequireAuth({ children }: { readonly children: ReactNode }) {
  const { status, signedOutByUser } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullScreenMessage title="Cargando…" />;
  if (status === 'unconfigured') {
    return (
      <FullScreenMessage
        title="Falta la configuración del servidor"
        body="Esta instalación no tiene definidos VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY. Consulta el README."
      />
    );
  }
  if (status === 'recovery') return <Navigate to="/restablecer" replace />;
  if (status === 'signed-out') {
    const redirect = location.pathname + location.search;
    const keep = !signedOutByUser && redirect !== '/';
    return <Navigate to={`/acceso${keep ? `?volver=${encodeURIComponent(redirect)}` : ''}`} replace />;
  }
  return children;
}

/** Solo admite rutas internas para evitar redirecciones abiertas. */
export function safeRedirect(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}
