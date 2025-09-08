import { FastifyInstance } from 'fastify';
import { MediaType, PrismaClient } from '../generated/prisma-client';
import { EventEmitter } from 'events';
import { buildApp } from '../api/app.js';
import { ServiceContainer } from '../services/container.js';
import { jest } from '@jest/globals';
import { randomUUID } from 'crypto';

export interface TestContext {
  app: FastifyInstance;
  prisma: PrismaClient;
  mockPrisma: any;
  container: ServiceContainer;
}

let testContext: TestContext | null = null;

export async function createTestApp(): Promise<TestContext> {
  if (testContext) {
    return testContext;
  }

  // Create mock Prisma client for testing
  const prisma = createMockPrisma() as unknown as PrismaClient;

  const events = new EventEmitter();

  // Create service container with test database
  const container = new ServiceContainer({
    prisma,
    events,
    config: {
      mediaDirectory: './test-media',
      exportDirectory: './test-exports',
      storage: {
        provider: 'local',
        local: {
          path: './test-storage',
        },
      },
    },
  });

  await container.initialize();

  // Build Fastify app
  const app = await buildApp(container);

  testContext = {
    app,
    prisma,
    mockPrisma: prisma,
    container,
  };

  return testContext;
}

export async function cleanupTestApp(): Promise<void> {
  if (testContext) {
    await testContext.app.close();
    await testContext.container.cleanup();
    await testContext.prisma.$disconnect();
    testContext = null;
  }
}

export async function clearDatabase(prisma: PrismaClient): Promise<void> {
  // Clear all tables in correct order to respect foreign key constraints
  await prisma.savedClip.deleteMany();
  await prisma.edit.deleteMany();
  await prisma.mediaFile.deleteMany();
  await prisma.job.deleteMany();
  await prisma.project.deleteMany();
}

export function createMockProject(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Test Project',
    description: 'A test project',
    settings: {},
    ...overrides,
  };
}

export function createMockProjectUpdate(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Updated Test Project',
    description: 'An updated test project',
    ...overrides,
  };
}

export function createMockMediaFile(overrides: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    path: '/test/sample.mp4',
    hash: randomUUID(),
    type: MediaType.VIDEO,
    metadata: {
      duration: 120,
      width: 1920,
      height: 1080,
      fps: 30,
      bitrate: 5000,
      codec: 'h264',
      format: 'mp4',
    },
    ...overrides,
  };
}

export function createMockTranscriptionJob(
  mediaId: string,
  overrides: Record<string, unknown> = {}
) {
  return {
    type: 'TRANSCRIBE',
    payload: {
      mediaId,
      options: {
        provider: 'mock',
        outputFormats: ['json', 'vtt', 'srt', 'text'],
        ...(overrides.options || {}),
      },
    },
    priority: 5,
    ...overrides,
  };
}

export function createMockTranscriptionResult(overrides: Record<string, unknown> = {}) {
  const defaultSegments = [
    {
      id: randomUUID(),
      start: 0,
      end: 10,
      text: 'This is the first segment of transcribed audio.',
      confidence: 0.95,
    },
    {
      id: randomUUID(),
      start: 10,
      end: 20,
      text: 'This is the second segment with different content.',
      confidence: 0.92,
    },
    {
      id: randomUUID(),
      start: 20,
      end: 30,
      text: 'And here is the final segment of the sample.',
      confidence: 0.97,
    },
  ];

  const segments = overrides.segments || defaultSegments;

  return {
    text: (segments as any[]).map((s: { text: string }) => s.text).join(' '),
    segments,
    language: 'en',
    duration: 30,
    ...overrides,
  };
}

export function createMockPrisma() {
  return {
    project: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    mediaFile: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    edit: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    savedClip: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    job: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
  } as any;
}

export function createMockEvents() {
  return new EventEmitter();
}
