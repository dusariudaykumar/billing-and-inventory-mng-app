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
      // The default build is one file per icon, thousands of reads that take a minute on a busy disk.
      {
        find: /^lucide-react$/,
        replacement: `${root}/node_modules/lucide-react/dist/cjs/lucide-react.js`,
      },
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
    // Only stops a hung test: a busy machine can run a test ten times slower.
    testTimeout: 120_000,
    hookTimeout: 120_000,
    root,
  },
});
