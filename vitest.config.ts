import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Tests run against the source, so they don't need a build first.
    alias: {
      chronoglade: fileURLToPath(new URL('packages/core/src/index.ts', import.meta.url)),
    },
  },
  test: { include: ['packages/*/test/**/*.test.{ts,tsx}'] },
});
