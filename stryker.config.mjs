/**
 * Offline StrykerJS v10 + Vitest configuration for calibrating Layer 2
 * (Unasserted Coverage / Illusion Tests) against real surviving mutants.
 *
 * Architectural boundary: StrykerJS runs offline only to calibrate Layer 2
 * precision (>= 0.90) and recall (>= 0.85) — never in the PR hot path.
 *
 * @type {import('@stryker-mutator/api/core').PartialStrykerOptions}
 */
export default {
  packageManager: 'pnpm',
  testRunner: 'vitest',
  plugins: ['@stryker-mutator/vitest-runner'],
  vitest: {
    configFile: 'vitest.config.ts',
  },
  coverageAnalysis: 'perTest',
  mutate: [
    'packages/core/src/layers/layer2-coverage.ts',
    'benchmarks/layer2-calibration/**/*.ts',
    '!**/*.test.ts',
    '!**/*.spec.ts',
  ],
  reporters: ['clear-text', 'progress', 'json'],
  jsonReporter: {
    fileName: 'benchmarks/layer2-calibration/stryker-report.json',
  },
  thresholds: {
    high: 90,
    low: 85,
    break: null,
  },
  concurrency: 2,
  timeoutMS: 15000,
  ignoreStatic: true,
  tempDirName: '.stryker-tmp',
  cleanTempDir: 'always',
};
