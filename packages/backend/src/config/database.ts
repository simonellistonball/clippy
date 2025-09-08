import { PrismaClient } from '../generated/prisma-client/index.js';

export interface DatabaseConfig {
  provider: string;
  url: string;
  pool: {
    min: number;
    max: number;
  };
}

export const databaseConfig: DatabaseConfig = {
  provider: process.env.DB_PROVIDER || 'postgresql',
  url: process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/clippy',
  pool: {
    min: parseInt(process.env.DB_POOL_MIN || '2'),
    max: parseInt(process.env.DB_POOL_MAX || '10')
  }
};

// Global Prisma client instance
let prisma: PrismaClient;

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

export function createPrismaClient(): PrismaClient {
  if (process.env.NODE_ENV === 'production') {
    prisma = new PrismaClient();
  } else {
    // In development, use a global variable to preserve the instance
    // across module reloads caused by HMR (Hot Module Replacement)
    if (!global.__prisma) {
      global.__prisma = new PrismaClient({
        log: ['query', 'info', 'warn', 'error']
      });
    }
    prisma = global.__prisma;
  }

  return prisma;
}

export function getPrismaClient(): PrismaClient {
  if (!prisma) {
    prisma = createPrismaClient();
  }
  return prisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
  }
}