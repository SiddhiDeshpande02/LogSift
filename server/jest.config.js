/**
 * Jest runs the server's native ES modules directly (no Babel), hence `transform: {}` and
 * the --experimental-vm-modules flag in the npm scripts.
 * @type {import('jest').Config}
 */
export default {
  testEnvironment: 'node',
  transform: {},
  setupFiles: ['<rootDir>/tests/setup/env.js'],
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  testTimeout: 15000,
  collectCoverageFrom: ['src/**/*.js', '!src/server.js'],
  coverageThreshold: {
    global: { statements: 85, branches: 75, functions: 85, lines: 85 },
  },
};
