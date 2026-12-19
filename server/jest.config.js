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
  // Plan thresholds: the algorithm core is held to a higher bar than the rest.
  coverageThreshold: {
    global: { statements: 75, branches: 75, functions: 75, lines: 75 },
    './src/core/': { statements: 90, branches: 90, functions: 90, lines: 90 },
  },
};
