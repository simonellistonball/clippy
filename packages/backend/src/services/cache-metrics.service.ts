export interface CacheMetrics {
  hits: number;
  misses: number;
  sets: number;
  deletes: number;
  errors: number;
  totalOperations: number;
  hitRate: number;
  missRate: number;
}

export interface CacheMetricsOptions {
  enableMetrics?: boolean;
  metricsPrefix?: string;
}

export interface PrometheusMetric {
  name: string;
  help: string;
  type: 'counter' | 'gauge' | 'histogram' | 'summary';
  labels?: Record<string, string>;
  value: number;
}

export class CacheMetricsCollector {
  private metrics: Map<string, CacheMetrics> = new Map();
  private readonly enableMetrics: boolean;
  private readonly metricsPrefix: string;

  constructor(options: CacheMetricsOptions = {}) {
    this.enableMetrics = options.enableMetrics ?? true;
    this.metricsPrefix = options.metricsPrefix ?? 'cache';
  }

  private getMetrics(cacheType: string): CacheMetrics {
    if (!this.metrics.has(cacheType)) {
      this.metrics.set(cacheType, {
        hits: 0,
        misses: 0,
        sets: 0,
        deletes: 0,
        errors: 0,
        totalOperations: 0,
        hitRate: 0,
        missRate: 0
      });
    }
    return this.metrics.get(cacheType)!;
  }

  private updateRates(metrics: CacheMetrics): void {
    const total = metrics.hits + metrics.misses;
    if (total > 0) {
      metrics.hitRate = metrics.hits / total;
      metrics.missRate = metrics.misses / total;
    } else {
      metrics.hitRate = 0;
      metrics.missRate = 0;
    }
    metrics.totalOperations = metrics.hits + metrics.misses + metrics.sets + metrics.deletes;
  }

  recordHit(cacheType: string): void {
    if (!this.enableMetrics) return;
    
    const metrics = this.getMetrics(cacheType);
    metrics.hits++;
    this.updateRates(metrics);
  }

  recordMiss(cacheType: string): void {
    if (!this.enableMetrics) return;
    
    const metrics = this.getMetrics(cacheType);
    metrics.misses++;
    this.updateRates(metrics);
  }

  recordSet(cacheType: string): void {
    if (!this.enableMetrics) return;
    
    const metrics = this.getMetrics(cacheType);
    metrics.sets++;
    this.updateRates(metrics);
  }

  recordDelete(cacheType: string): void {
    if (!this.enableMetrics) return;
    
    const metrics = this.getMetrics(cacheType);
    metrics.deletes++;
    this.updateRates(metrics);
  }

  recordError(cacheType: string): void {
    if (!this.enableMetrics) return;
    
    const metrics = this.getMetrics(cacheType);
    metrics.errors++;
    this.updateRates(metrics);
  }

  getMetricsForCache(cacheType: string): CacheMetrics {
    return { ...this.getMetrics(cacheType) };
  }

  getAllMetrics(): Record<string, CacheMetrics> {
    const result: Record<string, CacheMetrics> = {};
    for (const [cacheType, metrics] of Array.from(this.metrics.entries())) {
      result[cacheType] = { ...metrics };
    }
    return result;
  }

  getFormattedMetrics(): string {
    const allMetrics = this.getAllMetrics();
    const lines: string[] = ['Cache Metrics Summary:', '='.repeat(50)];

    for (const [cacheType, metrics] of Object.entries(allMetrics)) {
      lines.push(`\n${cacheType.toUpperCase()} Cache:`);
      lines.push(`  Hits: ${metrics.hits.toLocaleString()}`);
      lines.push(`  Misses: ${metrics.misses.toLocaleString()}`);
      lines.push(`  Hit Rate: ${(metrics.hitRate * 100).toFixed(2)}%`);
      lines.push(`  Miss Rate: ${(metrics.missRate * 100).toFixed(2)}%`);
      lines.push(`  Sets: ${metrics.sets.toLocaleString()}`);
      lines.push(`  Deletes: ${metrics.deletes.toLocaleString()}`);
      lines.push(`  Errors: ${metrics.errors.toLocaleString()}`);
      lines.push(`  Total Operations: ${metrics.totalOperations.toLocaleString()}`);
    }

    return lines.join('\n');
  }

  resetMetrics(cacheType?: string): void {
    if (cacheType) {
      this.metrics.delete(cacheType);
    } else {
      this.metrics.clear();
    }
  }

  exportMetricsAsJSON(): string {
    return JSON.stringify({
      timestamp: new Date().toISOString(),
      prefix: this.metricsPrefix,
      metrics: this.getAllMetrics()
    }, null, 2);
  }

  // Prometheus-compatible metrics export
  exportPrometheusMetrics(): PrometheusMetric[] {
    const prometheusMetrics: PrometheusMetric[] = [];
    
    for (const [cacheType, metrics] of Array.from(this.metrics.entries())) {
      const labels = { cache_type: cacheType };
      
      // Counter metrics
      prometheusMetrics.push({
        name: `${this.metricsPrefix}_operations_total`,
        help: 'Total number of cache operations',
        type: 'counter',
        labels: { ...labels, operation: 'hit' },
        value: metrics.hits
      });
      
      prometheusMetrics.push({
        name: `${this.metricsPrefix}_operations_total`,
        help: 'Total number of cache operations',
        type: 'counter',
        labels: { ...labels, operation: 'miss' },
        value: metrics.misses
      });
      
      prometheusMetrics.push({
        name: `${this.metricsPrefix}_operations_total`,
        help: 'Total number of cache operations',
        type: 'counter',
        labels: { ...labels, operation: 'set' },
        value: metrics.sets
      });
      
      prometheusMetrics.push({
        name: `${this.metricsPrefix}_operations_total`,
        help: 'Total number of cache operations',
        type: 'counter',
        labels: { ...labels, operation: 'delete' },
        value: metrics.deletes
      });
      
      prometheusMetrics.push({
        name: `${this.metricsPrefix}_errors_total`,
        help: 'Total number of cache errors',
        type: 'counter',
        labels,
        value: metrics.errors
      });
      
      // Gauge metrics
      prometheusMetrics.push({
        name: `${this.metricsPrefix}_hit_ratio`,
        help: 'Cache hit ratio (0-1)',
        type: 'gauge',
        labels,
        value: metrics.hitRate
      });
      
      prometheusMetrics.push({
        name: `${this.metricsPrefix}_miss_ratio`,
        help: 'Cache miss ratio (0-1)',
        type: 'gauge',
        labels,
        value: metrics.missRate
      });
    }
    
    return prometheusMetrics;
  }

  // Export in Prometheus exposition format
  exportPrometheusText(): string {
    const metrics = this.exportPrometheusMetrics();
    const lines: string[] = [];
    const seenMetrics = new Set<string>();
    
    for (const metric of metrics) {
      // Add HELP and TYPE lines only once per metric name
      if (!seenMetrics.has(metric.name)) {
        lines.push(`# HELP ${metric.name} ${metric.help}`);
        lines.push(`# TYPE ${metric.name} ${metric.type}`);
        seenMetrics.add(metric.name);
      }
      
      // Format labels
      let labelStr = '';
      if (metric.labels && Object.keys(metric.labels).length > 0) {
        const labelPairs = Object.entries(metric.labels)
          .map(([key, value]) => `${key}="${value}"`)
          .join(',');
        labelStr = `{${labelPairs}}`;
      }
      
      lines.push(`${metric.name}${labelStr} ${metric.value}`);
    }
    
    return lines.join('\n') + '\n';
  }
}

// Global metrics collector instance
export const globalCacheMetrics = new CacheMetricsCollector();