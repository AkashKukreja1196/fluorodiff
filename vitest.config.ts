import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const resolvePath = (relativePath: string): string =>
  fileURLToPath(new URL(relativePath, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@fluorodiff/core/browser': resolvePath('./packages/core/src/browser.ts'),
      '@fluorodiff/core/schema': resolvePath('./packages/core/src/schema/index.ts'),
      '@fluorodiff/core': resolvePath('./packages/core/src/index.ts'),
      '@fluorodiff/fixtures': resolvePath('./packages/fixtures/src/index.ts'),
    },
  },
  test: {
    include: [
      'packages/*/test/**/*.test.ts',
      'apps/*/tests/unit/**/*.test.ts',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json-summary'],
      include: ['packages/core/src/**/*.ts'],
    },
  },
});
