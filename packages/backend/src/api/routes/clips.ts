import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  SaveClipSchema,
  SearchTranscriptsResponseSchema,
  PaginationSchema,
  ErrorResponseSchema,
  MediaType,
} from '@clippy/shared';

const ClipsSearchSchema = z.object({
  q: z.string().min(1),
  mediaIds: z.array(z.string().uuid()).optional(),
  minDuration: z.coerce.number().positive().optional(),
  maxDuration: z.coerce.number().positive().optional(),
  speakerId: z.string().optional(),
  limit: z.coerce.number().int().positive().max(100).optional().default(50),
});

const ClipsListQuerySchema = PaginationSchema.extend({
  projectId: z.string().uuid().optional(),
  tags: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform(val => {
      if (typeof val === 'string') {
        return val
          .split(',')
          .map(tag => tag.trim())
          .filter(tag => tag.length > 0);
      }
      return val;
    }),
  sourceType: z.nativeEnum(MediaType).optional(),
});

const clipRoutes: FastifyPluginAsync = async function (fastify) {
  const { log } = fastify;

  log.info('Clips routes registered');

  // Search clips based on transcript content
  fastify.get(
    '/search',
    {
      schema: {
        querystring: ClipsSearchSchema,
        response: {
          200: SearchTranscriptsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const query = ClipsSearchSchema.parse(request.query);

      // Use the existing searchTranscripts functionality from media service
      const result = await media.searchTranscripts(query.q, {
        mediaIds: query.mediaIds,
        page: 1,
        limit: query.limit,
      });

      // Transform the results to match the expected clip search format
      const clipResults = result.items.map((item: any) => ({
        mediaId: item.id,
        start: 0, // Will need proper implementation based on transcript data
        end: item.metadata?.duration || 0,
        transcript: item.analysis?.transcript || '',
        confidence: 1.0, // Placeholder
        speakers: [], // Will need proper implementation
        context: {
          before: '',
          after: '',
        },
      }));

      return {
        results: clipResults,
        total: result.total,
        query: query.q,
      };
    }
  );

  // List clips from library
  fastify.get(
    '/',
    {
      schema: {
        querystring: ClipsListQuerySchema,
        response: {
          200: z.object({
            items: z.array(z.any()),
            total: z.number(),
            page: z.number(),
            pages: z.number(),
            hasNext: z.boolean(),
            hasPrev: z.boolean(),
          }),
        },
      },
    },
    async (request, reply) => {
      const { clips } = request.services;
      const query = ClipsListQuerySchema.parse(request.query);

      const result = await clips.listClips({
        projectId: query.projectId,
        tags: query.tags,
        sourceType: query.sourceType,
        page: query.page,
        limit: query.limit,
        sortBy: query.sortBy,
        order: query.order,
      });

      return result;
    }
  );

  // Save clip
  fastify.post(
    '/',
    {
      schema: {
        body: SaveClipSchema,
        response: {
          400: ErrorResponseSchema,
          404: ErrorResponseSchema,
          201: z.any(), // SavedClip response
        },
      },
    },
    async (request, reply) => {
      const { clips } = request.services;
      const input = SaveClipSchema.parse(request.body);

      try {
        const savedClip = await clips.saveClip(input);
        return reply.status(201).send(savedClip);
      } catch (error: any) {
        if (error.name === 'NotFoundError') {
          return reply.status(404).send({
            error: {
              code: 'MEDIA_NOT_FOUND',
              message: error.message,
            },
          });
        }
        if (error.name === 'ValidationError') {
          return reply.status(400).send({
            error: {
              code: 'VALIDATION_ERROR',
              message: error.message,
            },
          });
        }
        throw error;
      }
    }
  );
};

export default clipRoutes;
