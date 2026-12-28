import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['test/**/*.test.ts'], testTimeout: 20_000, env: { ZUESLY_MOCK_DELAY_MS: '0' } },
});
