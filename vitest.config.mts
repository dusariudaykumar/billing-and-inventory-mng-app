import { fileURLToPath } from 'url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, '');

export default defineConfig({
  // tsconfig keeps JSX for Next to compile; tests compile it here.
  oxc: { jsx: { runtime: 'automatic' } },
  resolve: {
    alias: [
      // Tests build edits with the phone's own code (mobile/src/bill/draft.ts), which imports its '@/format'.
      { find: /^@\/format$/, replacement: `${root}/mobile/src/format.ts` },
      { find: /^@\//, replacement: `${root}/` },
      {
        find: /^(lib|models|interfaces|store|middleware|helpers)\//,
        replacement: `${root}/$1/`,
      },
    ],
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    globalSetup: ['tests/helpers/shared-mongo.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    root,
  },
});
