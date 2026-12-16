import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // The unit tests cover the pure modules; the popup is covered end to end.
      include: ['src/core/**'],
      reporter: ['text', 'html', 'json-summary'],
      // Just under today's numbers, so a change that drops tests fails CI.
      thresholds: { statements: 92, branches: 90, functions: 95, lines: 94 },
    },
  },
});
