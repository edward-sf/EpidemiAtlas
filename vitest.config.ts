import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { env: { DATA_ROOT: process.env.DATA_ROOT ?? 'fixtures/mini' } },
});
