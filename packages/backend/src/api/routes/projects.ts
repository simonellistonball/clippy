import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { 
  CreateProjectSchema, 
  UpdateProjectSchema,
  ProjectResponseSchema,
  PaginatedProjectsResponseSchema,
  ProjectWithStatsSchema
} from '@clippy/shared';

const projectRoutes: FastifyPluginAsync = async function (fastify) {
  const { log } = fastify;

  // List all projects
  fastify.get('/', {
    schema: {
      response: {
        200: PaginatedProjectsResponseSchema
      }
    }
  }, async (request, reply) => {
    const { project } = request.services;
    const options = {
      page: 1,
      limit: 20,
      sortBy: 'updatedAt',
      order: 'desc' as const
    };
    
    const result = await project.list(options);
    return reply.send(result);
  });

  // Get project by ID with statistics
  fastify.get('/:id', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      }),
      response: {
        200: ProjectWithStatsSchema
      }
    }
  }, async (request, reply) => {
    const { project } = request.services;
    const { id } = request.params as { id: string };
    
    const result = await project.getWithStats(id);
    return reply.send(result);
  });

  // Create new project
  fastify.post('/', {
    schema: {
      body: CreateProjectSchema,
      response: {
        201: ProjectResponseSchema
      }
    }
  }, async (request, reply) => {
    const { project } = request.services;
    const data = CreateProjectSchema.parse(request.body);
    
    const result = await project.create(data);
    return reply.status(201).send(result);
  });

  // Update project
  fastify.patch('/:id', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      }),
      body: UpdateProjectSchema,
      response: {
        200: ProjectResponseSchema
      }
    }
  }, async (request, reply) => {
    const { project } = request.services;
    const { id } = request.params as { id: string };
    const data = UpdateProjectSchema.parse(request.body);
    
    const result = await project.update(id, data);
    return reply.send(result);
  });

  // Delete project
  fastify.delete('/:id', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      })
    }
  }, async (request, reply) => {
    const { project } = request.services;
    const { id } = request.params as { id: string };
    
    await project.delete(id);
    return reply.status(204).send();
  });


  log.info('Project routes registered');
};

export default projectRoutes;