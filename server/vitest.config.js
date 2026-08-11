import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { DB_PATH: ':memory:', JWT_SECRET: 'test-secret', MONGODB_URI: 'memory' },
    fileParallelism: false,
    testTimeout: 25000,
    hookTimeout: 40000,
  },
});
