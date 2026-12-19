import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

/**
 * Root ESLint flat config for the whole monorepo.
 * Encodes the Section 3 conventions as rules where a linter can check them:
 * no console, ~40-line functions, and a framework-free core/.
 */
export default [
  {
    ignores: ['**/node_modules/**', '**/coverage/**', '**/dist/**', '**/build/**'],
  },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
    },
    rules: {
      'no-console': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'no-var': 'error',
      'max-lines-per-function': [
        'warn',
        { max: 40, skipBlankLines: true, skipComments: true, IIFEs: true },
      ],
    },
  },
  {
    files: ['server/**/*.js', '*.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // The algorithm core must stay pure: no web framework, no database driver, no I/O.
    files: ['server/src/core/**/*.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['express', 'mongoose', 'mongodb', 'fs', 'node:fs', 'http', 'node:http'],
          patterns: ['**/modules/**', '**/middleware/**', '**/config/**', '**/jobs/**'],
        },
      ],
    },
  },
  {
    files: ['server/tests/**/*.js', '**/*.test.{js,jsx}'],
    languageOptions: { globals: { ...globals.node, ...globals.jest } },
    rules: { 'max-lines-per-function': 'off' },
  },
  {
    files: ['client/**/*.{js,jsx}'],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    // JSX markup is long but flat; components get more room (see docs/DECISIONS.md D-021).
    files: ['client/**/*.jsx'],
    rules: {
      'max-lines-per-function': ['warn', { max: 60, skipBlankLines: true, skipComments: true }],
    },
  },
  prettier,
];
