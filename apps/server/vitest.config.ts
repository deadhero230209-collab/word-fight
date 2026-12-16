import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // avoids fs.realpath calls (workspace packages are plain TS sources)
    preserveSymlinks: true,
  },
  test: {
    include: ['test/**/*.test.ts'],
  },
});
