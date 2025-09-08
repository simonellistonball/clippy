import { Redis } from 'ioredis';
import { globalCacheMetrics } from './cache-metrics.service.js';

export interface CacheService {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  flush(): Promise<void>;
  disconnect(): Promise<void>;
  getCacheType(): string;
}

export class RedisCacheService implements CacheService {
  private redis: Redis;
  private readonly cacheType = 'redis';

  constructor(redisUrl: string) {
    this.redis = new Redis(redisUrl);
  }

  getCacheType(): string {
    return this.cacheType;
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.redis.get(key);
      const result = value ? JSON.parse(value) : null;
      
      if (result !== null) {
        globalCacheMetrics.recordHit(this.cacheType);
      } else {
        globalCacheMetrics.recordMiss(this.cacheType);
      }
      
      return result;
    } catch (error) {
      globalCacheMetrics.recordError(this.cacheType);
      console.warn(`Cache get error for key ${key}:`, error);
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number = 300): Promise<void> {
    try {
      const serialized = JSON.stringify(value);
      if (ttlSeconds > 0) {
        await this.redis.setex(key, ttlSeconds, serialized);
      } else {
        await this.redis.set(key, serialized);
      }
      globalCacheMetrics.recordSet(this.cacheType);
    } catch (error) {
      globalCacheMetrics.recordError(this.cacheType);
      console.warn(`Cache set error for key ${key}:`, error);
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.redis.del(key);
      globalCacheMetrics.recordDelete(this.cacheType);
    } catch (error) {
      globalCacheMetrics.recordError(this.cacheType);
      console.warn(`Cache delete error for key ${key}:`, error);
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const result = await this.redis.exists(key);
      const exists = result === 1;
      
      if (exists) {
        globalCacheMetrics.recordHit(this.cacheType);
      } else {
        globalCacheMetrics.recordMiss(this.cacheType);
      }
      
      return exists;
    } catch (error) {
      globalCacheMetrics.recordError(this.cacheType);
      console.warn(`Cache exists error for key ${key}:`, error);
      return false;
    }
  }

  async flush(): Promise<void> {
    try {
      await this.redis.flushall();
    } catch (error) {
      console.warn('Cache flush error:', error);
    }
  }

  async disconnect(): Promise<void> {
    await this.redis.disconnect();
  }
}

export class InMemoryCacheService implements CacheService {
  private cache = new Map<string, { value: any; expires: number }>();
  private cleanupInterval?: NodeJS.Timeout;
  private readonly cacheType = 'memory';

  constructor() {
    // Clean up expired entries every 5 minutes
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 5 * 60 * 1000);
  }

  getCacheType(): string {
    return this.cacheType;
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = this.cache.get(key);
    
    if (!entry) {
      globalCacheMetrics.recordMiss(this.cacheType);
      return null;
    }
    
    if (entry.expires > 0 && Date.now() > entry.expires) {
      this.cache.delete(key);
      globalCacheMetrics.recordMiss(this.cacheType);
      return null;
    }
    
    globalCacheMetrics.recordHit(this.cacheType);
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number = 300): Promise<void> {
    const expires = ttlSeconds > 0 ? Date.now() + (ttlSeconds * 1000) : 0;
    this.cache.set(key, { value, expires });
    globalCacheMetrics.recordSet(this.cacheType);
  }

  async delete(key: string): Promise<void> {
    this.cache.delete(key);
    globalCacheMetrics.recordDelete(this.cacheType);
  }

  async exists(key: string): Promise<boolean> {
    const entry = this.cache.get(key);
    
    if (!entry) {
      globalCacheMetrics.recordMiss(this.cacheType);
      return false;
    }
    
    if (entry.expires > 0 && Date.now() > entry.expires) {
      this.cache.delete(key);
      globalCacheMetrics.recordMiss(this.cacheType);
      return false;
    }
    
    globalCacheMetrics.recordHit(this.cacheType);
    return true;
  }

  async flush(): Promise<void> {
    this.cache.clear();
  }

  async disconnect(): Promise<void> {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    this.cache.clear();
  }

  private cleanup(): void {
    const now = Date.now();
    const keysToDelete: string[] = [];
    
    for (const [key, entry] of this.cache.entries()) {
      if (entry.expires > 0 && now > entry.expires) {
        keysToDelete.push(key);
      }
    }
    
    keysToDelete.forEach(key => this.cache.delete(key));
  }
}