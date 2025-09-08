import type { FastifyPluginAsync } from 'fastify';
import { RenderJobSchema } from '@clippy/shared';

const renderRoutes: FastifyPluginAsync = async function (fastify) {
  // Start render job - placeholder
  fastify.post('/', {
    schema: { body: RenderJobSchema }
  }, async (request, reply) => {
    return reply.status(501).send({ message: 'Render routes not implemented yet' });
  });
};

export default renderRoutes;