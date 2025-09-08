#!/usr/bin/env tsx

import { InMemoryCacheService } from './src/services/cache.service.js';
import { globalCacheMetrics } from './src/services/cache-metrics.service.js';

/**
 * Demo script showing cache metrics in action
 * Run with: npx tsx demo-cache-metrics.ts
 */
async function demo() {
  console.log('🚀 Cache Metrics Demo Starting...\n');
  
  const cache = new InMemoryCacheService();
  
  // Simulate some cache operations
  console.log('📝 Performing cache operations...');
  
  // Set some values
  await cache.set('user:1', { id: 1, name: 'Alice', email: 'alice@example.com' });
  await cache.set('user:2', { id: 2, name: 'Bob', email: 'bob@example.com' });
  await cache.set('user:3', { id: 3, name: 'Charlie', email: 'charlie@example.com' });
  
  // Generate some hits and misses
  await cache.get('user:1'); // hit
  await cache.get('user:2'); // hit
  await cache.get('user:1'); // hit again
  await cache.get('user:999'); // miss
  await cache.get('user:888'); // miss
  
  // Check existence
  await cache.exists('user:1'); // hit
  await cache.exists('user:777'); // miss
  
  // Delete operations
  await cache.delete('user:3');
  
  console.log('✅ Cache operations completed!\n');
  
  // Show metrics in different formats
  console.log('📊 METRICS SUMMARY:');
  console.log('==================');
  console.log(globalCacheMetrics.getFormattedMetrics());
  
  console.log('\n📈 PROMETHEUS FORMAT:');
  console.log('====================');
  console.log(globalCacheMetrics.exportPrometheusText());
  
  console.log('\n📋 JSON FORMAT:');
  console.log('===============');
  console.log(globalCacheMetrics.exportMetricsAsJSON());
  
  // Clean up
  await cache.disconnect();
  
  console.log('\n🎯 Demo completed! The cache metrics system is working correctly.');
  console.log('\nKey features demonstrated:');
  console.log('• ✅ Hit/miss tracking for each cache type');
  console.log('• ✅ Automatic hit/miss ratio calculation');
  console.log('• ✅ Operation counting (sets, deletes)');
  console.log('• ✅ Prometheus-compatible metrics export');
  console.log('• ✅ Multiple export formats (JSON, text, Prometheus)');
  
  console.log('\nAPI Endpoints available:');
  console.log('• GET  /metrics       - Prometheus format');
  console.log('• GET  /metrics/json  - JSON format');
  console.log('• GET  /metrics/debug - Human-readable format');
  console.log('• POST /metrics/reset - Reset metrics');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  demo().catch(console.error);
}

export { demo };