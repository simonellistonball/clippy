import { 
  CacheMetricsCollector, 
  globalCacheMetrics,
  type CacheMetrics 
} from '../../services/cache-metrics.service.js';
import { 
  RedisCacheService, 
  InMemoryCacheService 
} from '../../services/cache.service.js';

describe('CacheMetricsCollector', () => {
  let metricsCollector: CacheMetricsCollector;

  beforeEach(() => {
    metricsCollector = new CacheMetricsCollector();
  });

  afterEach(() => {
    metricsCollector.resetMetrics();
  });

  describe('Basic Metrics Collection', () => {
    test('should track cache hits', () => {
      metricsCollector.recordHit('redis');
      metricsCollector.recordHit('redis');
      metricsCollector.recordHit('memory');

      const redisMetrics = metricsCollector.getMetricsForCache('redis');
      const memoryMetrics = metricsCollector.getMetricsForCache('memory');

      expect(redisMetrics.hits).toBe(2);
      expect(memoryMetrics.hits).toBe(1);
    });

    test('should track cache misses', () => {
      metricsCollector.recordMiss('redis');
      metricsCollector.recordMiss('redis');
      metricsCollector.recordMiss('memory');

      const redisMetrics = metricsCollector.getMetricsForCache('redis');
      const memoryMetrics = metricsCollector.getMetricsForCache('memory');

      expect(redisMetrics.misses).toBe(2);
      expect(memoryMetrics.misses).toBe(1);
    });

    test('should calculate hit and miss rates correctly', () => {
      // Redis: 3 hits, 2 misses = 60% hit rate, 40% miss rate
      metricsCollector.recordHit('redis');
      metricsCollector.recordHit('redis');
      metricsCollector.recordHit('redis');
      metricsCollector.recordMiss('redis');
      metricsCollector.recordMiss('redis');

      const redisMetrics = metricsCollector.getMetricsForCache('redis');
      expect(redisMetrics.hitRate).toBeCloseTo(0.6, 2);
      expect(redisMetrics.missRate).toBeCloseTo(0.4, 2);
    });

    test('should track set and delete operations', () => {
      metricsCollector.recordSet('redis');
      metricsCollector.recordSet('redis');
      metricsCollector.recordDelete('redis');

      const redisMetrics = metricsCollector.getMetricsForCache('redis');
      expect(redisMetrics.sets).toBe(2);
      expect(redisMetrics.deletes).toBe(1);
    });

    test('should track errors', () => {
      metricsCollector.recordError('redis');
      metricsCollector.recordError('memory');

      const redisMetrics = metricsCollector.getMetricsForCache('redis');
      const memoryMetrics = metricsCollector.getMetricsForCache('memory');

      expect(redisMetrics.errors).toBe(1);
      expect(memoryMetrics.errors).toBe(1);
    });
  });

  describe('Metrics Export', () => {
    beforeEach(() => {
      // Set up some test data
      metricsCollector.recordHit('redis');
      metricsCollector.recordHit('redis');
      metricsCollector.recordMiss('redis');
      metricsCollector.recordSet('redis');
      metricsCollector.recordDelete('redis');
      metricsCollector.recordError('redis');

      metricsCollector.recordHit('memory');
      metricsCollector.recordMiss('memory');
      metricsCollector.recordSet('memory');
    });

    test('should export JSON metrics correctly', () => {
      const jsonString = metricsCollector.exportMetricsAsJSON();
      const parsed = JSON.parse(jsonString);

      expect(parsed).toHaveProperty('timestamp');
      expect(parsed).toHaveProperty('prefix', 'cache');
      expect(parsed).toHaveProperty('metrics');
      expect(parsed.metrics).toHaveProperty('redis');
      expect(parsed.metrics).toHaveProperty('memory');
    });

    test('should export Prometheus metrics correctly', () => {
      const prometheusMetrics = metricsCollector.exportPrometheusMetrics();

      expect(prometheusMetrics).toBeInstanceOf(Array);
      expect(prometheusMetrics.length).toBeGreaterThan(0);

      // Check for expected metric names
      const metricNames = prometheusMetrics.map(m => m.name);
      expect(metricNames).toContain('cache_operations_total');
      expect(metricNames).toContain('cache_errors_total');
      expect(metricNames).toContain('cache_hit_ratio');
      expect(metricNames).toContain('cache_miss_ratio');

      // Check for proper labels
      const redisHitMetric = prometheusMetrics.find(
        m => m.name === 'cache_operations_total' && 
        m.labels?.cache_type === 'redis' && 
        m.labels?.operation === 'hit'
      );
      expect(redisHitMetric).toBeDefined();
      expect(redisHitMetric?.value).toBe(2);
    });

    test('should export Prometheus text format correctly', () => {
      const prometheusText = metricsCollector.exportPrometheusText();

      expect(prometheusText).toContain('# HELP cache_operations_total');
      expect(prometheusText).toContain('# TYPE cache_operations_total counter');
      expect(prometheusText).toContain('cache_operations_total{cache_type="redis",operation="hit"} 2');
      expect(prometheusText).toContain('cache_hit_ratio{cache_type="redis"} 0.666');
    });

    test('should export formatted metrics for human reading', () => {
      const formatted = metricsCollector.getFormattedMetrics();

      expect(formatted).toContain('Cache Metrics Summary:');
      expect(formatted).toContain('REDIS Cache:');
      expect(formatted).toContain('MEMORY Cache:');
      expect(formatted).toContain('Hit Rate: 66.67%');
      expect(formatted).toContain('Hits: 2');
    });
  });

  describe('Metrics Reset', () => {
    test('should reset metrics for specific cache type', () => {
      metricsCollector.recordHit('redis');
      metricsCollector.recordHit('memory');

      metricsCollector.resetMetrics('redis');

      const redisMetrics = metricsCollector.getMetricsForCache('redis');
      const memoryMetrics = metricsCollector.getMetricsForCache('memory');

      expect(redisMetrics.hits).toBe(0);
      expect(memoryMetrics.hits).toBe(1);
    });

    test('should reset all metrics when no cache type specified', () => {
      metricsCollector.recordHit('redis');
      metricsCollector.recordHit('memory');

      metricsCollector.resetMetrics();

      const redisMetrics = metricsCollector.getMetricsForCache('redis');
      const memoryMetrics = metricsCollector.getMetricsForCache('memory');

      expect(redisMetrics.hits).toBe(0);
      expect(memoryMetrics.hits).toBe(0);
    });
  });

  describe('Metrics Options', () => {
    test('should disable metrics when enableMetrics is false', () => {
      const disabledCollector = new CacheMetricsCollector({ enableMetrics: false });
      
      disabledCollector.recordHit('redis');
      disabledCollector.recordMiss('redis');

      const metrics = disabledCollector.getMetricsForCache('redis');
      expect(metrics.hits).toBe(0);
      expect(metrics.misses).toBe(0);
    });

    test('should use custom prefix', () => {
      const customCollector = new CacheMetricsCollector({ metricsPrefix: 'app_cache' });
      
      customCollector.recordHit('redis');
      
      const prometheusMetrics = customCollector.exportPrometheusMetrics();
      const metricNames = prometheusMetrics.map(m => m.name);
      
      expect(metricNames).toContain('app_cache_operations_total');
      expect(metricNames).toContain('app_cache_hit_ratio');
    });
  });
});

describe('Cache Service Integration', () => {
  let inMemoryCache: InMemoryCacheService;

  beforeEach(() => {
    inMemoryCache = new InMemoryCacheService();
    globalCacheMetrics.resetMetrics();
  });

  afterEach(async () => {
    await inMemoryCache.disconnect();
  });

  test('should track metrics for InMemoryCacheService operations', async () => {
    // Test set operation
    await inMemoryCache.set('test-key', 'test-value');
    
    // Test hit
    const value = await inMemoryCache.get('test-key');
    expect(value).toBe('test-value');
    
    // Test miss
    const missValue = await inMemoryCache.get('non-existent-key');
    expect(missValue).toBeNull();
    
    // Test exists (should be a hit)
    const exists = await inMemoryCache.exists('test-key');
    expect(exists).toBe(true);
    
    // Test delete
    await inMemoryCache.delete('test-key');

    const metrics = globalCacheMetrics.getMetricsForCache('memory');
    expect(metrics.sets).toBe(1);
    expect(metrics.hits).toBe(2); // get hit + exists hit
    expect(metrics.misses).toBe(1); // get miss
    expect(metrics.deletes).toBe(1);
    expect(metrics.hitRate).toBeCloseTo(0.667, 2);
  });

  test('should track cache type correctly', () => {
    expect(inMemoryCache.getCacheType()).toBe('memory');
  });
});