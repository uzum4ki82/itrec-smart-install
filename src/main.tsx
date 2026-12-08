import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { router } from '@/app/router';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { captureInstallPrompt, isStandalone, requestPersistentStorage } from '@/lib/pwa';
import './index.css';

captureInstallPrompt();
// Instalada, el navegador concede sin preguntar que no se borren los datos sin conexión.
if (isStandalone()) void requestPersistentStorage();

const container = document.getElementById('root');
if (!container) throw new Error('No se encontró el elemento #root');

createRoot(container).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
);
