import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppShell } from '@/app/AppShell';
import { PendingScreen } from '@/app/PendingScreen';
import { NotFound } from '@/app/NotFound';
import { RouteError } from '@/app/RouteError';
import { loaders } from '@/app/screenLoaders';
import { SCREENS, type ScreenDef } from '@/app/screens';
import { DataProvider } from '@/data/DataProvider';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { ResetPasswordScreen } from '@/features/auth/ResetPasswordScreen';
import { LoadingRows } from '@/ui/Page';

/** Carga diferida por pantalla: el arranque solo descarga lo imprescindible. */
function lazyScreen<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  const Screen = lazy<ComponentType>(async () => ({ default: (await load())[name] as ComponentType }));
  return (
    <Suspense fallback={<LoadingRows />}>
      <Screen />
    </Suspense>
  );
}

const PUBLIC_IDS = new Set(['login', 'reset-password']);

function elementFor(screen: ScreenDef): ReactNode {
  switch (screen.id) {
    case 'login':
      return <LoginScreen />;
    case 'reset-password':
      return <ResetPasswordScreen />;
    case 'dashboard':
      return lazyScreen(loaders.dashboard, 'DashboardScreen');
    case 'projects':
      return lazyScreen(loaders.projects, 'ProjectsScreen');
    case 'new-project':
      return lazyScreen(loaders.newProject, 'NewProjectScreen');
    case 'project-detail':
      return lazyScreen(loaders.projectDetail, 'ProjectDetailScreen');
    case 'rooms':
      return lazyScreen(loaders.room, 'RoomScreen');
    case 'clients':
      return lazyScreen(loaders.clients, 'ClientsScreen');
    case 'client-detail':
      return lazyScreen(loaders.clientDetail, 'ClientDetailScreen');
    case 'settings':
      return lazyScreen(loaders.settings, 'SettingsScreen');
    case 'wall-photos':
      return lazyScreen(loaders.wallPhotos, 'WallPhotosScreen');
    case 'photo':
      return lazyScreen(loaders.photo, 'PhotoScreen');
    case 'capture':
      return lazyScreen(loaders.capture, 'CaptureScreen');
    case 'measurements':
      return lazyScreen(loaders.measurements, 'MeasurementsScreen');
    case 'room-editor':
      return lazyScreen(loaders.roomEditor, 'RoomEditorScreen');
    case 'plan-editor':
      return lazyScreen(loaders.editorPicker, 'PlanEditorScreen');
    case 'project-quantities':
      return lazyScreen(loaders.quantities, 'ProjectQuantitiesScreen');
    case 'materials':
      return lazyScreen(loaders.catalog, 'CatalogScreen');
    case 'estimates':
      return lazyScreen(loaders.estimates, 'EstimatesScreen');
    case 'estimate':
      return lazyScreen(loaders.estimate, 'EstimateScreen');
    case 'documents':
      return lazyScreen(loaders.documents, 'DocumentsScreen');
    case 'photo-editor':
      return lazyScreen(loaders.editorPicker, 'PhotoEditorScreen');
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
        <DataProvider>
          <AppShell />
        </DataProvider>
      </RequireAuth>
    ),
    errorElement: <RouteError />,
    children: [{ errorElement: <RouteError />, children: [...privateRoutes, { path: '*', element: <NotFound /> }] }],
  },
]);
