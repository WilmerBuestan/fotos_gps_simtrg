// ============================================================
// ESLint (configuración plana, ESLint 9) — análisis estático
// Reglas recomendadas de JavaScript y TypeScript, igual que en el
// Laboratorio 03 del taller CI/CD. Se aplican a src/ y test/.
// ============================================================
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist/**', 'coverage/**', 'node_modules/**'] },
  {
    files: ['src/**/*.ts', 'test/**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: {
      globals: { ...globals.node, ...globals.jest },
    },
  },
);
