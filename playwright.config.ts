import { defineConfig, devices } from '@playwright/test';

// Permite usar un Chromium ya instalado (p. ej. en CI o contenedores sin descarga):
// PW_CHROMIUM_PATH=/ruta/a/chrome npm run test:e2e
const executablePath = process.env.PW_CHROMIUM_PATH;
const launchOptions = executablePath ? { executablePath } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173' },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'], launchOptions } },
    { name: 'windows', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 }, launchOptions } },
  ],
});
