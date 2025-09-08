import { EventEmitter } from 'events';
import { PrismaClient } from '../generated/prisma-client';
import { getPrismaClient } from '../config/database.js';
import { CacheService, RedisCacheService, InMemoryCacheService } from './cache.service.js';
import { StorageService } from '../storage/storage.service.js';
import { ProjectService } from './project.service.js';
import { MediaService } from './media.service.js';
import { EditService } from './edit.service.js';
import { ClipsService } from './clips.service.js';
import { JobQueueService } from './job-queue.service.js';
import { queueConfig } from '../config/queue.js';
import { disconnectRedis } from '../config/redis.js';

export interface ServiceContainer {
  // Core services
  events: EventEmitter;
  cache?: CacheService;
  storage: StorageService;

  // Business services
  project: ProjectService;
  media: MediaService;
  edit: EditService;
  clips: ClipsService;
  jobQueue: JobQueueService;

  // Lifecycle methods
  initialize?(): Promise<void>;
  cleanup(): Promise<void>;
}

export async function createServiceContainer(): Promise<ServiceContainer> {
  const prisma = getPrismaClient();
  const events = new EventEmitter();

  // Setup cache service
  let cache: CacheService | undefined;
  if (queueConfig.provider === 'redis' && process.env.REDIS_URL) {
    cache = new RedisCacheService(process.env.REDIS_URL);
  } else {
    cache = new InMemoryCacheService();
  }

  // Setup storage service
  const storage = new StorageService();
  await storage.initialize();

  // Create service context
  const context = {
    prisma,
    cache,
    storage,
    events,
  };

  // Initialize business services
  const project = new ProjectService(context);
  const media = new MediaService(context);
  const edit = new EditService(context);
  const clips = new ClipsService(context);
  const jobQueue = new JobQueueService(context);

  // Start the job queue processing
  await jobQueue.start();

  const container: ServiceContainer = {
    events,
    cache,
    storage,
    project,
    media,
    edit,
    clips,
    jobQueue,

    async cleanup() {
      // Stop job queue
      await jobQueue.stop();

      // Cleanup services
      await project.cleanup();
      await media.cleanup();
      await edit.cleanup();
      await clips.cleanup();

      // Disconnect cache
      if (cache) {
        await cache.disconnect();
      }

      // Cleanup storage
      await storage.cleanup();

      // Disconnect Redis
      await disconnectRedis();

      // Disconnect database
      await prisma.$disconnect();

      console.log('Service container cleaned up');
    },
  };

  // Setup graceful shutdown
  const gracefulShutdown = async (signal: string) => {
    console.log(`Received ${signal}, starting graceful shutdown...`);
    await container.cleanup();
    process.exit(0);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  return container;
}

export class ServiceContainer {
  public events: EventEmitter;
  public cache?: CacheService;
  public storage: StorageService;
  public project: ProjectService;
  public media: MediaService;
  public edit: EditService;
  public clips: ClipsService;
  public jobQueue: JobQueueService;

  constructor(config: { prisma: PrismaClient; events: EventEmitter; config: any }) {
    this.events = config.events;

    // Setup cache service (simple in-memory for tests)
    this.cache = new InMemoryCacheService();

    // Setup storage service
    this.storage = new StorageService();

    // Create service context
    const context = {
      prisma: config.prisma,
      cache: this.cache,
      storage: this.storage,
      events: this.events,
    };

    // Initialize business services
    this.project = new ProjectService(context);
    this.media = new MediaService(context);
    this.edit = new EditService(context);
    this.clips = new ClipsService(context);
    this.jobQueue = new JobQueueService(context);
  }

  async initialize?(): Promise<void> {
    await this.storage.initialize();
    // Start the job queue processing in tests is optional
    // await this.jobQueue.start();
  }

  async cleanup(): Promise<void> {
    // Stop job queue if running
    try {
      await this.jobQueue.stop();
    } catch (error) {
      // Ignore if not started
    }

    // Cleanup services
    if (this.project.cleanup) await this.project.cleanup();
    if (this.media.cleanup) await this.media.cleanup();
    if (this.edit.cleanup) await this.edit.cleanup();
    if (this.clips.cleanup) await this.clips.cleanup();

    // Disconnect cache
    if (this.cache) {
      await this.cache.disconnect();
    }

    // Cleanup storage
    if (this.storage) {
      await this.storage.cleanup();
    }
  }
}
