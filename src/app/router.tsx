import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppShell } from '@/app/AppShell';
import { PendingScreen } from '@/app/PendingScreen';
import { NotFound } from '@/app/NotFound';
import { SCREENS, type ScreenDef } from '@/app/screens';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { ResetPasswordScreen } from '@/features/auth/ResetPasswordScreen';
import { SettingsScreen } from '@/features/settings/SettingsScreen';

const PUBLIC_IDS = new Set(['login', 'reset-password']);

function elementFor(screen: ScreenDef) {
  switch (screen.id) {
    case 'login':
      return <LoginScreen />;
    case 'reset-password':
      return <ResetPasswordScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <PendingScreen screen={screen} />;
  }
}

const privateRoutes: RouteObject[] = SCREENS.filter((s) => !PUBLIC_IDS.has(s.id)).map((screen) =>
  screen.path === '/' ? { index: true, element: elementFor(screen) } : { path: screen.path.slice(1), element: elementFor(screen) },
);

export const router = createBrowserRouter([
  ...SCREENS.filter((s) => PUBLIC_IDS.has(s.id)).map((s) => ({ path: s.path, element: elementFor(s) })),
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [...privateRoutes, { path: '*', element: <NotFound /> }],
  },
]);
