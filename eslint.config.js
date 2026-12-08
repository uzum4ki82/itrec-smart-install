import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', 'node_modules', 'playwright-report', 'test-results', 'supabase/functions'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.strict],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
  {
    // El dominio es lógica pura: prohibido importar UI, red o almacenamiento.
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['react', 'react-*', '@supabase/*', 'dexie', 'konva', '@/features/*', '@/ui/*', '@/data/*'] }],
    },
  },
  {
    // Cálculo numérico con vectores y matrices de tamaño fijo: los índices están garantizados
    // por construcción y las pruebas; las aserciones ! evitan ruido sin perder seguridad.
    files: ['src/domain/geometry/**/*.ts', 'src/domain/**/*.test.ts', 'src/data/**/*.test.ts', 'src/features/**/*.test.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    files: ['**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: { ...globals.node } },
  },
);
