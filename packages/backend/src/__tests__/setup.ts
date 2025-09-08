import { beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';

beforeAll(async () => {
  // Global test setup
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.REDIS_URL = 'redis://localhost:6379';
});

afterAll(async () => {
  // Global test cleanup
});

beforeEach(async () => {
  // Reset before each test
});

afterEach(async () => {
  // Cleanup after each test
});