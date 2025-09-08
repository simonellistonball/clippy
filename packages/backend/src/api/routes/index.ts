import type { FastifyPluginAsync } from 'fastify';
import projectRoutes from './projects.js';
import mediaRoutes from './media.js';
import jobRoutes from './jobs.js';
import editRoutes from './edits.js';
import clipRoutes from './clips.js';
import renderRoutes from './render.js';
import compilationRoutes from './compilation.js';
import analysisRoutes from './analysis.js';
import metricsRoutes from './metrics.js';

const routes: FastifyPluginAsync = async function (fastify) {
  // Register all route modules
  await fastify.register(projectRoutes, { prefix: '/projects' });
  await fastify.register(mediaRoutes, { prefix: '/media' });
  await fastify.register(editRoutes, { prefix: '/edits' });
  await fastify.register(clipRoutes, { prefix: '/clips' });
  await fastify.register(jobRoutes, { prefix: '/jobs' });
  await fastify.register(renderRoutes, { prefix: '/render' });
  await fastify.register(compilationRoutes, { prefix: '/compile' });
  await fastify.register(analysisRoutes, { prefix: '/analysis' });
  await fastify.register(metricsRoutes, { prefix: '/metrics' });

  fastify.log.info('All API routes registered including metrics');
};

export { routes as setupRoutes };