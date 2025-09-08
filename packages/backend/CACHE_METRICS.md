# Cache Metrics Documentation

This document describes the cache metrics system implemented for tracking cache performance across different cache types.

## Overview

The cache metrics system provides comprehensive monitoring of cache operations including hit/miss rates, operation counts, and error tracking. It supports both Redis and in-memory cache implementations and exports metrics in Prometheus-compatible format.

## Features

- **Multiple Cache Types**: Tracks metrics separately for Redis and in-memory caches
- **Comprehensive Metrics**: Monitors hits, misses, sets, deletes, and errors
- **Hit/Miss Rates**: Automatically calculates and tracks hit and miss ratios
- **Prometheus Integration**: Exports metrics in Prometheus exposition format
- **Multiple Export Formats**: JSON, human-readable text, and Prometheus text formats
- **Real-time Tracking**: Metrics are updated in real-time as cache operations occur

## Metrics Collected

For each cache type, the following metrics are tracked:

| Metric | Type | Description |
|--------|------|-------------|
| `cache_operations_total{operation="hit"}` | Counter | Number of successful cache hits |
| `cache_operations_total{operation="miss"}` | Counter | Number of cache misses |
| `cache_operations_total{operation="set"}` | Counter | Number of cache set operations |
| `cache_operations_total{operation="delete"}` | Counter | Number of cache delete operations |
| `cache_errors_total` | Counter | Number of cache operation errors |
| `cache_hit_ratio` | Gauge | Cache hit ratio (0-1) |
| `cache_miss_ratio` | Gauge | Cache miss ratio (0-1) |

## API Endpoints

The metrics system exposes the following HTTP endpoints:

### `/metrics` (Prometheus Format)
Returns metrics in Prometheus exposition format for scraping by Prometheus.

**Example Response:**
```
# HELP cache_operations_total Total number of cache operations
# TYPE cache_operations_total counter
cache_operations_total{cache_type="redis",operation="hit"} 150
cache_operations_total{cache_type="redis",operation="miss"} 25
cache_operations_total{cache_type="memory",operation="hit"} 89
# HELP cache_hit_ratio Cache hit ratio (0-1)
# TYPE cache_hit_ratio gauge
cache_hit_ratio{cache_type="redis"} 0.857
```

### `/metrics/json` (JSON Format)
Returns metrics in JSON format for programmatic access.

**Example Response:**
```json
{
  "timestamp": "2025-01-01T12:00:00.000Z",
  "prefix": "cache",
  "metrics": {
    "redis": {
      "hits": 150,
      "misses": 25,
      "sets": 200,
      "deletes": 15,
      "errors": 2,
      "totalOperations": 390,
      "hitRate": 0.857,
      "missRate": 0.143
    },
    "memory": {
      "hits": 89,
      "misses": 12,
      "sets": 95,
      "deletes": 8,
      "errors": 0,
      "totalOperations": 204,
      "hitRate": 0.881,
      "missRate": 0.119
    }
  }
}
```

### `/metrics/debug` (Human-Readable Format)
Returns metrics in a human-readable format for debugging.

**Example Response:**
```
Cache Metrics Summary:
==================================================

REDIS Cache:
  Hits: 150
  Misses: 25
  Hit Rate: 85.71%
  Miss Rate: 14.29%
  Sets: 200
  Deletes: 15
  Errors: 2
  Total Operations: 390

MEMORY Cache:
  Hits: 89
  Misses: 12
  Hit Rate: 88.12%
  Miss Rate: 11.88%
  Sets: 95
  Deletes: 8
  Errors: 0
  Total Operations: 204
```

### `/metrics/reset` (POST)
Resets metrics for debugging purposes.

**Request Body:**
```json
{
  "cacheType": "redis"  // Optional: reset specific cache type, omit to reset all
}
```

## Integration with Cache Services

The metrics system is automatically integrated with both cache implementations:

### RedisCacheService
- Cache type label: `redis`
- Tracks all Redis operations including connection errors
- Handles JSON serialization errors as cache errors

### InMemoryCacheService  
- Cache type label: `memory`
- Tracks in-memory cache operations
- Handles TTL expiration as cache misses

## Configuration

The metrics collector can be configured with options:

```typescript
import { CacheMetricsCollector } from './cache-metrics.service.js';

const metrics = new CacheMetricsCollector({
  enableMetrics: true,        // Enable/disable metrics collection
  metricsPrefix: 'app_cache'  // Custom prefix for metric names
});
```

## Prometheus Integration

To integrate with Prometheus, add the following to your `prometheus.yml`:

```yaml
scrape_configs:
  - job_name: 'clippy-cache-metrics'
    static_configs:
      - targets: ['localhost:3000']
    scrape_interval: 15s
    metrics_path: /metrics
```

## Performance Considerations

- Metrics collection has minimal overhead
- Metrics are stored in memory using efficient Map structures
- Hit/miss ratios are calculated on-demand
- Global metrics instance is shared across all cache operations

## Usage Example

```typescript
import { globalCacheMetrics } from './cache-metrics.service.js';

// Get metrics for a specific cache type
const redisMetrics = globalCacheMetrics.getMetricsForCache('redis');
console.log(`Redis hit rate: ${(redisMetrics.hitRate * 100).toFixed(2)}%`);

// Export Prometheus metrics
const prometheusText = globalCacheMetrics.exportPrometheusText();

// Reset metrics (useful for testing)
globalCacheMetrics.resetMetrics('redis');
```

## Monitoring Dashboard

The metrics can be visualized using Prometheus and Grafana. Suggested dashboard panels:

1. **Hit Rate Over Time** - Line chart showing hit rates for each cache type
2. **Operations Per Second** - Rate of cache operations by type
3. **Error Rate** - Rate of cache errors
4. **Cache Distribution** - Pie chart showing operation distribution by cache type

## Testing

Comprehensive tests are available in `src/__tests__/services/cache-metrics.test.ts` covering:
- Basic metrics collection
- Rate calculations
- Export formats
- Cache service integration
- Configuration options