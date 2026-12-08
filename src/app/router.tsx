import { createBrowserRouter } from 'react-router';
import { AppShell } from '@/app/AppShell';
import { PendingScreen } from '@/app/PendingScreen';
import { NotFound } from '@/app/NotFound';
import { SCREENS } from '@/app/screens';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      ...SCREENS.map((screen) =>
        screen.path === '/'
          ? { index: true, element: <PendingScreen screen={screen} /> }
          : { path: screen.path.slice(1), element: <PendingScreen screen={screen} /> },
      ),
      { path: '*', element: <NotFound /> },
    ],
  },
]);
