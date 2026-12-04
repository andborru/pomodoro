import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Testene trenger en kjørende Postgres (docker compose up -d).
    testTimeout: 20_000,
    hookTimeout: 30_000,
    globalSetup: ['./src/tests/global-setup.ts'],
    // Testfilene deler database – kjør dem sekvensielt.
    fileParallelism: false,
  },
});
