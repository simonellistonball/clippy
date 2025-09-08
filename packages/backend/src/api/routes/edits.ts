import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  CreateEditSchema,
  UpdateEditSchema,
  EditResponseSchema,
  PaginatedEditsResponseSchema,
  PaginatedEditHistoryResponseSchema,
  PaginationSchema
} from '@clippy/shared';

const editRoutes: FastifyPluginAsync = async function (fastify) {
  const { log } = fastify;

  // List edits with optional filters
  fastify.get('/', {
    schema: {
      querystring: PaginationSchema.extend({
        projectId: z.string().uuid().optional(),
        locked: z.boolean().optional()
      }),
      response: {
        200: PaginatedEditsResponseSchema
      }
    }
  }, async (request, reply) => {
    const { edit } = request.services;
    const query = request.query as any;

    const result = await edit.list({
      page: query.page,
      limit: query.limit,
      sortBy: query.sortBy,
      order: query.order,
      projectId: query.projectId,
      locked: query.locked
    });

    return reply.send(result);
  });

  // Get edit by ID
  fastify.get('/:id', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      }),
      response: {
        200: EditResponseSchema
      }
    }
  }, async (request, reply) => {
    const { edit } = request.services;
    const { id } = request.params as { id: string };

    const result = await edit.getById(id);
    return reply.send(result);
  });

  // Create new edit
  fastify.post('/', {
    schema: {
      body: CreateEditSchema,
      response: {
        201: EditResponseSchema
      }
    }
  }, async (request, reply) => {
    const { edit } = request.services;
    const data = CreateEditSchema.parse(request.body);

    const result = await edit.create(data);
    return reply.status(201).send(result);
  });

  // Update edit
  fastify.patch('/:id', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      }),
      body: UpdateEditSchema,
      response: {
        200: EditResponseSchema
      }
    }
  }, async (request, reply) => {
    const { edit } = request.services;
    const { id } = request.params as { id: string };
    const data = UpdateEditSchema.parse(request.body);

    const result = await edit.update(id, data);
    return reply.send(result);
  });

  // Delete edit
  fastify.delete('/:id', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      })
    }
  }, async (request, reply) => {
    const { edit } = request.services;
    const { id } = request.params as { id: string };

    await edit.delete(id);
    return reply.status(204).send();
  });

  // Duplicate edit
  fastify.post('/:id/duplicate', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      }),
      body: z.object({
        name: z.string().min(1).max(255).optional()
      }).optional(),
      response: {
        201: EditResponseSchema
      }
    }
  }, async (request, reply) => {
    const { edit } = request.services;
    const { id } = request.params as { id: string };
    const body = request.body as any;

    const result = await edit.duplicate(id, body?.name);
    return reply.status(201).send(result);
  });

  // Toggle lock/unlock edit
  fastify.post('/:id/toggle-lock', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      }),
      response: {
        200: EditResponseSchema
      }
    }
  }, async (request, reply) => {
    const { edit } = request.services;
    const { id } = request.params as { id: string };

    const result = await edit.toggleLock(id);
    return reply.send(result);
  });

  // Get edit history
  fastify.get('/:id/history', {
    schema: {
      params: z.object({
        id: z.string().uuid()
      }),
      querystring: PaginationSchema.omit({ sortBy: true }).extend({
        sortBy: z.enum(['version', 'createdAt']).optional().default('version')
      }),
      response: {
        200: PaginatedEditHistoryResponseSchema
      }
    }
  }, async (request, reply) => {
    const { edit } = request.services;
    const { id } = request.params as { id: string };
    const query = request.query as any;

    const result = await edit.getHistory({
      editId: id,
      page: query.page,
      limit: query.limit,
      sortBy: query.sortBy,
      order: query.order
    });

    return reply.send(result);
  });

  // Restore edit from history version
  fastify.post('/:id/restore/:version', {
    schema: {
      params: z.object({
        id: z.string().uuid(),
        version: z.coerce.number().int().positive()
      }),
      response: {
        200: EditResponseSchema
      }
    }
  }, async (request, reply) => {
    const { edit } = request.services;
    const { id, version } = request.params as { id: string; version: number };

    const result = await edit.restoreFromHistory(id, version);
    return reply.send(result);
  });

  log.info('Edit routes registered');
};

export default editRoutes;