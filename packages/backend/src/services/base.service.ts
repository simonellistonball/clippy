import { PrismaClient } from '../generated/prisma-client';
import { EventEmitter } from 'events';
import type { CacheService } from './cache.service.js';
import type { StorageService } from '../storage/storage.service.js';

export interface ServiceContext {
  prisma: PrismaClient;
  cache?: CacheService;
  storage?: StorageService;
  events: EventEmitter;
}

export abstract class BaseService extends EventEmitter {
  protected prisma: PrismaClient;
  protected cache?: CacheService;
  protected storage?: StorageService;
  protected events: EventEmitter;

  constructor(context: ServiceContext) {
    super();
    this.prisma = context.prisma;
    this.cache = context.cache;
    this.storage = context.storage;
    this.events = context.events;
  }

  /**
   * Execute operations within a database transaction
   */
  protected async withTransaction<T>(
    fn: (tx: PrismaClient) => Promise<T>
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  /**
   * Invalidate multiple cache keys
   */
  protected async invalidateCache(keys: string[]): Promise<void> {
    if (this.cache) {
      await Promise.all(keys.map(key => this.cache!.delete(key)));
    }
  }

  /**
   * Emit update event for real-time synchronization
   */
  protected emitUpdate(entity: string, id: string, data: any): void {
    const event = {
      type: 'update',
      entity,
      id,
      data,
      timestamp: new Date()
    };
    
    this.emit('update', event);
    this.events.emit('update', event);
  }

  /**
   * Emit progress update for long-running operations
   */
  protected emitProgress(
    jobId: string, 
    progress: number, 
    stage?: string, 
    eta?: number
  ): void {
    const event = {
      type: 'progress',
      jobId,
      progress,
      stage,
      eta,
      timestamp: new Date()
    };
    
    this.emit('progress', event);
    this.events.emit('progress', event);
  }

  /**
   * Emit error event
   */
  protected emitError(
    context: string,
    error: Error,
    metadata?: Record<string, any>
  ): void {
    const event = {
      type: 'error',
      context,
      error: {
        message: error.message,
        stack: error.stack,
        name: error.name
      },
      metadata,
      timestamp: new Date()
    };
    
    this.emit('error', event);
    this.events.emit('error', event);
  }

  /**
   * Generate cache key with consistent naming
   */
  protected generateCacheKey(prefix: string, ...parts: string[]): string {
    return [prefix, ...parts].join(':');
  }

  /**
   * Set cache with TTL
   */
  protected async setCache<T>(
    key: string, 
    value: T, 
    ttlSeconds: number = 300
  ): Promise<void> {
    if (this.cache) {
      await this.cache.set(key, value, ttlSeconds);
    }
  }

  /**
   * Get value from cache
   */
  protected async getCache<T>(key: string): Promise<T | null> {
    if (this.cache) {
      return await this.cache.get<T>(key);
    }
    return null;
  }

  /**
   * Handle paginated queries consistently
   */
  protected buildPaginationQuery(
    page: number = 1,
    limit: number = 20,
    sortBy: string = 'updatedAt',
    order: 'asc' | 'desc' = 'desc'
  ) {
    return {
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { [sortBy]: order }
    };
  }

  /**
   * Format paginated response
   */
  protected formatPaginatedResponse<T>(
    items: T[],
    total: number,
    page: number,
    limit: number
  ) {
    return {
      items,
      total,
      page,
      pages: Math.ceil(total / limit),
      hasNext: page * limit < total,
      hasPrev: page > 1
    };
  }

  /**
   * Validate UUID format
   */
  protected isValidUUID(uuid: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
  }

  /**
   * Create standardized error
   */
  protected createError(
    message: string,
    code: string = 'INTERNAL_ERROR',
    statusCode: number = 500,
    details?: Record<string, any>
  ): ServiceError {
    const error = new Error(message) as ServiceError;
    error.code = code;
    error.statusCode = statusCode;
    error.details = details;
    return error;
  }


  /**
   * Cleanup method called on service shutdown
   */
  async cleanup(): Promise<void> {
    // Override in derived classes if cleanup is needed
  }
}

export interface ServiceError extends Error {
  code: string;
  statusCode: number;
  details?: Record<string, any>;
}

export class NotFoundError extends Error {
  code = 'NOT_FOUND';
  statusCode = 404;
  
  constructor(resource: string, id?: string) {
    super(id ? `${resource} with ID ${id} not found` : `${resource} not found`);
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends Error {
  code = 'VALIDATION_ERROR';
  statusCode = 400;
  details: Record<string, any>;
  
  constructor(message: string, details: Record<string, any> = {}) {
    super(message);
    this.name = 'ValidationError';
    this.details = details;
  }
}

export class ConflictError extends Error {
  code = 'CONFLICT';
  statusCode = 409;
  
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export class UnauthorizedError extends Error {
  code = 'UNAUTHORIZED';
  statusCode = 401;
  
  constructor(message: string = 'Unauthorized') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends Error {
  code = 'FORBIDDEN';
  statusCode = 403;
  
  constructor(message: string = 'Forbidden') {
    super(message);
    this.name = 'ForbiddenError';
  }
}