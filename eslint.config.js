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
const rustCallsOnlyInServices = {
  regex: '(^|/)ipc/index\\.ts$',
  importNames: ['invoke', 'listen', 'createChannel'],
  message: "Call Rust only from a feature's services/ folder.",
};
const featuresOnlyThroughIndex = {
  // database/extensions/ is CodeMirror code the editor loads directly.
  regex: '^(\\./|(\\.\\./)+)(features/)?(app|workspace|notes|database|books|search|settings)/(?!index\\.ts$|extensions/)',
  message: 'Import another feature only through its index.ts.',
};
const logicStaysPure = {
  regex: '^(react|react-dom)(/|$)|^\\.\\./(services|hooks|state|components)/|\\.tsx$',
  message: 'logic/ holds pure functions: no React, services, hooks, state or components.',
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
    rules: { 'no-restricted-imports': restrictedImports(rustCallsOnlyInServices, featuresOnlyThroughIndex) },
  },
  {
    files: ['frontend/src/**/services/*.ts'],
    rules: { 'no-restricted-imports': restrictedImports(featuresOnlyThroughIndex) },
  },
  {
    files: ['frontend/src/**/logic/*.ts'],
    rules: { 'no-restricted-imports': restrictedImports(rustCallsOnlyInServices, featuresOnlyThroughIndex, logicStaysPure) },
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
