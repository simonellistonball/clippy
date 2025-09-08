import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

/**
 * Compilation routes - intelligent video compilation tools
 */

const compilationRoutes: FastifyPluginAsync = async function (fastify) {
  const { log } = fastify;

  // Create highlights compilation
  fastify.post(
    '/highlights',
    {
      schema: {
        body: z.object({
          mediaIds: z.array(z.string().uuid()).min(1),
          projectId: z.string().uuid().optional(),
          criteria: z.object({
            sentiment: z.enum(['positive', 'negative', 'neutral', 'mixed']).optional(),
            energy: z.enum(['high', 'medium', 'low']).optional(),
            keywords: z.array(z.string()).optional(),
            minClipDuration: z.coerce.number().positive().optional(),
            maxClipDuration: z.coerce.number().positive().optional(),
            speakerBalance: z.coerce.boolean().default(false),
          }),
          maxDuration: z.coerce.number().positive().optional(),
          transitions: z.string().optional(),
        }),
        response: {
          201: z.object({
            editId: z.string().uuid(),
            clipCount: z.number(),
            totalDuration: z.number(),
            clips: z.array(
              z.object({
                mediaId: z.string().uuid(),
                start: z.number(),
                end: z.number(),
                score: z.number(),
                reason: z.string(),
              })
            ),
          }),
        },
      },
    },
    async (request, reply) => {
      const { edit, project } = request.services;
      const data = request.body as any;

      // Get or create project for this compilation
      let projectId = data.projectId;
      if (!projectId) {
        const defaultProject = await project.create({
          name: 'Automated Compilations',
          description: 'Auto-generated project for compilation tasks',
        });
        projectId = defaultProject.id;
      }

      // TODO: Implement intelligent highlight compilation
      // For now, create a basic edit with placeholder logic
      const result = await edit.create({
        projectId,
        name: `Highlights - ${new Date().toISOString()}`,
        description: `Auto-generated highlights based on: ${JSON.stringify(data.criteria)}`,
        fps: 24,
        resolution: {
          width: 1024,
          height: 720,
        },
      });

      return reply.status(201).send({
        editId: result.id,
        clipCount: 0,
        totalDuration: 0,
        clips: [],
      });
    }
  );

  // Create topic-based compilation
  fastify.post(
    '/topics',
    {
      schema: {
        body: z.object({
          mediaIds: z.array(z.string().uuid()).min(1),
          projectId: z.string().uuid().optional(),
          topics: z.array(z.string()).min(1),
          minRelevance: z.coerce.number().min(0).max(1).default(0.5),
          groupByTopic: z.coerce.boolean().default(false),
          includeContext: z.coerce.number().min(0).default(0),
        }),
        response: {
          201: z.object({
            editId: z.string().uuid(),
            clips: z.array(z.any()),
            topics: z.array(z.string()),
          }),
        },
      },
    },
    async (request, reply) => {
      const { edit, project } = request.services;
      const data = request.body as any;

      // Get or create project for this compilation
      let projectId = data.projectId;
      if (!projectId) {
        const defaultProject = await project.create({
          name: 'Automated Compilations',
          description: 'Auto-generated project for compilation tasks',
        });
        projectId = defaultProject.id;
      }

      // TODO: Implement topic-based compilation using transcript search
      const result = await edit.create({
        projectId,
        name: `Topics: ${data.topics.join(', ')} - ${new Date().toISOString()}`,
        description: `Auto-generated compilation for topics: ${data.topics.join(', ')}`,
        fps: 24,
        resolution: {
          width: 1024,
          height: 720,
        },
      });

      return reply.status(201).send({
        editId: result.id,
        clips: [],
        topics: data.topics,
      });
    }
  );

  // Remove silence compilation
  fastify.post(
    '/remove-silence',
    {
      schema: {
        body: z.object({
          mediaId: z.string().uuid(),
          projectId: z.string().uuid().optional(),
          silenceThreshold: z.coerce.number().default(-30),
          minSilenceDuration: z.coerce.number().positive().default(1.0),
          padding: z.coerce.number().min(0).default(0.1),
        }),
        response: {
          201: z.object({
            editId: z.string().uuid(),
            originalDuration: z.number(),
            newDuration: z.number(),
            silenceRemoved: z.number(),
            clipsCreated: z.number(),
          }),
        },
      },
    },
    async (request, reply) => {
      const { edit, media, project } = request.services;
      const data = request.body as any;

      // Get original media info
      const mediaFile = await media.getById(data.mediaId);
      const originalDuration = mediaFile.metadata.duration || 0;

      // Get or create project for this compilation
      let projectId = data.projectId;
      if (!projectId) {
        const defaultProject = await project.create({
          name: 'Automated Compilations',
          description: 'Auto-generated project for compilation tasks',
        });
        projectId = defaultProject.id;
      }

      // TODO: Implement silence removal using audio analysis
      const result = await edit.create({
        projectId,
        name: `No Silence - ${mediaFile.metadata.filename || mediaFile.id}`,
        description: `Auto-generated edit with silence removed (threshold: ${data.silenceThreshold}dB)`,
        fps: 24,
        resolution: {
          width: 1024,
          height: 720,
        },
      });

      return reply.status(201).send({
        editId: result.id,
        originalDuration,
        newDuration: originalDuration * 0.8, // Placeholder - assume 20% silence removed
        silenceRemoved: originalDuration * 0.2,
        clipsCreated: 0,
      });
    }
  );

  log.info('Compilation routes registered');
};

export default compilationRoutes;
