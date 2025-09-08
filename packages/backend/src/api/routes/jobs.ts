import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { 
  JobCreateSchema,
  JobResponseSchema,
  PaginatedJobsResponseSchema
} from '@clippy/shared';

const jobRoutes: FastifyPluginAsync = async function (fastify) {
  const { log } = fastify;

  // List jobs
  fastify.get('/', {
    schema: {
      response: {
        200: PaginatedJobsResponseSchema
      }
    }
  }, async (request, reply) => {
    const { jobQueue } = request.services;
    const query = request.query as any;
    
    const result = await jobQueue.list({
      projectId: query.projectId,
      type: query.type,
      status: query.status,
      page: query.page || 1,
      limit: query.limit || 20
    });
    
    return reply.send(result);
  });

  // Get job details
  fastify.get('/:id', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      }),
      response: {
        200: JobResponseSchema
      }
    }
  }, async (request, reply) => {
    const { jobQueue } = request.services;
    const { id } = request.params as { id: string };
    
    const result = await jobQueue.getJob(id);
    return reply.send(result);
  });

  // Create job manually
  fastify.post('/', {
    schema: {
      body: JobCreateSchema
      // response: {
      //   201: JobResponseSchema
      // }
    }
  }, async (request, reply) => {
    const { jobQueue } = request.services;
    const data = JobCreateSchema.parse(request.body);
    
    const jobId = await jobQueue.enqueue(
      data.type,
      data.payload,
      data.priority,
      data.dependsOn
    );
    
    const job = await jobQueue.getJob(jobId);
    return reply.status(201).send(job);
  });

  // Cancel job
  fastify.post('/:id/cancel', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      })
    }
  }, async (request, reply) => {
    const { jobQueue } = request.services;
    const { id } = request.params as { id: string };
    
    const success = await jobQueue.cancelJob(id);
    return reply.send({ success });
  });

  // Retry failed job
  fastify.post('/:id/retry', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      }),
      response: {
        200: JobResponseSchema
      }
    }
  }, async (request, reply) => {
    const { jobQueue } = request.services;
    const { id } = request.params as { id: string };
    
    await jobQueue.retryJob(id);
    const job = await jobQueue.getJob(id);
    return reply.send(job);
  });

  // Get job logs
  fastify.get('/:id/logs', {
    schema: {
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' }
        },
        required: ['id']
      }
    }
  }, async (request, reply) => {
    const { jobQueue } = request.services;
    const { id } = request.params as { id: string };
    
    const logs = await jobQueue.getJobLogs(id);
    return reply.send({ logs });
  });

  // Get queue statistics
  fastify.get('/stats', async (request, reply) => {
    const { jobQueue } = request.services;
    
    const stats = await jobQueue.getQueueStats();
    return reply.send(stats);
  });

  log.info('Job routes registered');
};

export default jobRoutes;