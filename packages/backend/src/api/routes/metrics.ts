import type { FastifyPluginAsync } from 'fastify';
import { globalCacheMetrics } from '../../services/cache-metrics.service.js';

const metricsRoutes: FastifyPluginAsync = async function (fastify) {
  // Prometheus metrics endpoint
  fastify.get('/', async (request, reply) => {
    try {
      const prometheusFormat = globalCacheMetrics.exportPrometheusText();
      reply.type('text/plain; charset=utf-8');
      return prometheusFormat;
    } catch (error) {
      console.error('Error exporting metrics:', error);
      reply.code(500);
      return 'Error generating metrics';
    }
  });

  // JSON metrics endpoint for debugging
  fastify.get('/json', async (request, reply) => {
    try {
      const jsonFormat = globalCacheMetrics.exportMetricsAsJSON();
      reply.type('application/json');
      return JSON.parse(jsonFormat);
    } catch (error) {
      console.error('Error exporting JSON metrics:', error);
      reply.code(500);
      return { error: 'Error generating metrics' };
    }
  });

  // Human-readable metrics endpoint for debugging
  fastify.get('/debug', async (request, reply) => {
    try {
      const formattedMetrics = globalCacheMetrics.getFormattedMetrics();
      reply.type('text/plain; charset=utf-8');
      return formattedMetrics;
    } catch (error) {
      console.error('Error exporting formatted metrics:', error);
      reply.code(500);
      return 'Error generating metrics';
    }
  });

  // Reset metrics endpoint (for testing/debugging)
  fastify.post('/reset', async (request, reply) => {
    try {
      const { cacheType } = request.body as { cacheType?: string };
      globalCacheMetrics.resetMetrics(cacheType);
      return { 
        message: cacheType ? `Metrics reset for ${cacheType}` : 'All metrics reset' 
      };
    } catch (error) {
      console.error('Error resetting metrics:', error);
      reply.code(500);
      return { error: 'Error resetting metrics' };
    }
  });
};

export default metricsRoutes;