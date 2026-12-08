import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import eslintReact from '@eslint-react/eslint-plugin';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import playwright from 'eslint-plugin-playwright';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default defineConfig(
  globalIgnores(['**/dist/', '**/coverage/', '**/playwright-report/', '**/test-results/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      eqeqeq: ['error', 'always'],
      'no-console': 'error',
    },
  },
  // React app (scoped so the server and tooling are not linted with browser/React rules).
  // @eslint-react also provides the Rules of Hooks / exhaustive-deps checks.
  ...[eslintReact.configs['recommended-typescript'], jsxA11y.configs.recommended].map((config) => ({
    ...config,
    files: ['apps/web/**/*.{ts,tsx}'],
  })),
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
  },
  // End-to-end tests: catches missing awaits on Playwright assertions, focused tests, etc.
  { ...playwright.configs['flat/recommended'], files: ['e2e/tests/**/*.ts'] },
  {
    files: ['**/*.config.{js,ts}', 'e2e/**/*.ts', '**/scripts/**'],
    rules: { 'no-console': 'off' },
  },
  // Must be last: turns off stylistic rules that conflict with Prettier.
  prettier,
);
