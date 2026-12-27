import js from '@eslint/js';
import globals from 'globals';

export const ZERO_DOM_CORE_FILES = [
  'public/play/domain-core.js',
  'public/play/rules.js',
  'public/play/boss.js',
  'public/play/hints.js',
  'public/play/view-model.js',
  'public/play/forecast.js',
  'public/play/scenarios.js',
  'public/play/run.js',
  'public/play/daily.js',
  'public/play/duels.js',
  'public/play/solver.js',
  'public/play/codex.js',
  'public/play/sound-themes.js',
  'public/play/act-one.js',
  'public/play/project.js',
  'public/play/sources.js',
  'public/play/receipts.js',
  'public/play/release.js',
  'public/play/demo.js',
  'public/play/build-graph.js',
  'public/play/workshops.js',
  'public/play/thursday.js',
  'public/play/i18n/index.js',
  'public/play/i18n/plural.js',
];

// Cross-runtime ES2024 + standard Web/Node 22 APIs only (forbids DOM globals like
// document/window/localStorage AND Node-only globals like process/require/Buffer).
const ZERO_DOM_GLOBALS = {
  ...globals.es2024,
  URL: 'readonly',
  URLSearchParams: 'readonly',
  TextEncoder: 'readonly',
  TextDecoder: 'readonly',
  btoa: 'readonly',
  atob: 'readonly',
  fetch: 'readonly',
  console: 'readonly',
  structuredClone: 'readonly',
  GAKernel: 'readonly',
};

const SHARED_RULES = {
  ...js.configs.recommended.rules,
  'no-useless-assignment': 'warn',
  'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-control-regex': 'off',
  'no-useless-escape': 'off',
};

export default [
  {
    ignores: [
      'node_modules/**',
      'docs/**',
      'public/play/assets/**',
      'public/play/style-pack/**',
    ],
  },
  // 1. Classic script kernel (sourceType: 'script', global GAKernel)
  {
    files: ['public/play/ga-kernel.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'script',
      globals: {
        ...globals.browser,
        GAKernel: 'writable',
      },
    },
    rules: {
      'no-undef': 'error',
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-dupe-args': 'error',
      'no-const-assign': 'error',
    },
  },
  // 2. Deterministic zero-DOM core modules (no DOM globals, no Node-only globals)
  {
    files: ZERO_DOM_CORE_FILES,
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: ZERO_DOM_GLOBALS,
    },
    rules: SHARED_RULES,
  },
  // 3. Browser runtime files under public/ (browser globals only, NO Node globals)
  {
    files: ['public/**/*.js'],
    ignores: ['public/play/ga-kernel.js', ...ZERO_DOM_CORE_FILES],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        GAKernel: 'readonly',
      },
    },
    rules: SHARED_RULES,
  },
  // 4. Pure Node scripts, headless agents, and ESLint config
  {
    files: ['agents/**/*.mjs', 'eslint.config.mjs'],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
    rules: SHARED_RULES,
  },
  // 5. Tooling scripts & Playwright/unit tests (Node + browser context inside page.evaluate)
  {
    files: ['scripts/**/*.mjs', 'test/**/*.mjs'],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
        GAKernel: 'readonly',
        GAME_RULES: 'readonly',
        __GA__: 'readonly',
        __GA_READY__: 'readonly',
        __GA_SOUND__: 'readonly',
        __GA_VFX__: 'readonly',
      },
    },
    rules: SHARED_RULES,
  },
];
