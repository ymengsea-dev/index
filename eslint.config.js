import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// "Local first": the UI never talks to the network. The CSP blocks it too.
const networkGlobals = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({
  name,
  message: 'The UI never uses the network. Call a Rust command through shared/ipc instead.',
}));

const tauriPaths = [
  { name: '@tauri-apps/api/core', message: 'Use frontend/src/shared/ipc instead.' },
  { name: '@tauri-apps/api/event', message: 'Use listen from frontend/src/shared/ipc instead.' },
];

// Folder rules for the UI (see "Frontend folders" in CLAUDE.md).
const rustCallsOnlyInApi = {
  regex: '(^|/)ipc/client\\.ts$',
  importNames: ['invoke', 'listen', 'createChannel'],
  message: "Call Rust only from a feature's api.ts.",
};
const utilsStayPure = {
  regex: '^(react|react-dom)(/|$)|(^|/)(api\\.ts$|(hooks|state|components)/)|\\.tsx$',
  message: 'utils/ holds pure functions: no React, api, hooks, state or components.',
};

function restrictedImports(...patterns) {
  return ['error', { paths: tauriPaths, patterns }];
}

export default defineConfig(
  { ignores: ['dist/**', 'target/**', 'backend/**', '**/node_modules/**', 'frontend/src/shared/ipc/bindings/**'] },

  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      'no-restricted-globals': ['error', ...networkGlobals],
      'no-restricted-imports': restrictedImports(),
    },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrictedImports(rustCallsOnlyInApi) },
  },
  {
    files: ['frontend/src/**/api.ts'],
    rules: { 'no-restricted-imports': restrictedImports() },
  },
  {
    files: ['frontend/src/**/utils/*.ts'],
    rules: { 'no-restricted-imports': restrictedImports(rustCallsOnlyInApi, utilsStayPure) },
  },
  {
    files: ['frontend/src/shared/ipc/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ['**/*.{js,mjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: { process: 'readonly', console: 'readonly' } },
  },
);
