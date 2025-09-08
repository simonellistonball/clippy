import { ErrorResponseSchema } from '@clippy/shared';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

/**
 * Analysis routes - media analysis and information extraction
 */

const analysisRoutes: FastifyPluginAsync = async function (fastify) {
  const { log } = fastify;

  // Get transcript for media
  fastify.get(
    '/:mediaId/transcript',
    {
      schema: {
        params: z.object({
          mediaId: z.string().uuid(),
        }),
        querystring: z
          .object({
            search: z.string().optional(),
            speakerId: z.string().optional(),
            startTime: z.coerce.number().min(0).optional(),
            endTime: z.coerce.number().positive().optional(),
          })
          .optional(),
        response: {
          404: ErrorResponseSchema,
          200: z.object({
            segments: z.array(
              z.object({
                start: z.number(),
                end: z.number(),
                text: z.string(),
                speaker: z.string().optional(),
                confidence: z.number(),
                words: z
                  .array(
                    z.object({
                      word: z.string(),
                      start: z.number(),
                      end: z.number(),
                      confidence: z.number(),
                    })
                  )
                  .optional(),
              })
            ),
          }),
        },
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const { mediaId } = request.params as { mediaId: string };
      const query = request.query as any;

      // Get media file with analysis data
      const mediaFile = await media.getById(mediaId);

      if (!mediaFile.analysis?.transcript) {
        return reply.status(404).send({
          error: {
            code: 'TRANSCRIPT_NOT_FOUND',
            message: 'No transcript available for this media file. Run analysis first.',
          },
        });
      }

      let segments = mediaFile.analysis.transcript.segments || [];

      // Apply filters
      if (query.search) {
        segments = segments.filter((segment: any) =>
          segment.text.toLowerCase().includes(query.search.toLowerCase())
        );
      }

      if (query.speakerId) {
        segments = segments.filter((segment: any) => segment.speaker === query.speakerId);
      }

      if (query.startTime !== undefined || query.endTime !== undefined) {
        segments = segments.filter((segment: any) => {
          if (query.startTime !== undefined && segment.end < query.startTime) return false;
          if (query.endTime !== undefined && segment.start > query.endTime) return false;
          return true;
        });
      }

      return reply.send({ segments });
    }
  );

  // Get scene detection results
  fastify.get(
    '/:mediaId/scenes',
    {
      schema: {
        params: z.object({
          mediaId: z.string().uuid(),
        }),
        querystring: z
          .object({
            threshold: z.coerce.number().min(0).max(1).optional(),
          })
          .optional(),
        response: {
          404: ErrorResponseSchema,
          200: z.object({
            scenes: z.array(
              z.object({
                index: z.number(),
                startTime: z.number(),
                endTime: z.number(),
                duration: z.number(),
                keyFrame: z.string().optional(),
                type: z.string(),
              })
            ),
          }),
        },
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const { mediaId } = request.params as { mediaId: string };
      const query = request.query as any;

      // Get media file with analysis data
      const mediaFile = await media.getById(mediaId);

      if (!mediaFile.analysis?.scenes) {
        return reply.status(404).send({
          error: {
            code: 'SCENES_NOT_FOUND',
            message: 'No scene detection available for this media file. Run analysis first.',
          },
        });
      }

      let scenes = mediaFile.analysis.scenes || [];

      // Apply threshold filter if provided
      if (query.threshold !== undefined) {
        scenes = scenes.filter((scene: any) => (scene.confidence || 1) >= query.threshold);
      }

      return reply.send({ scenes });
    }
  );

  // Generate AI summary of media content
  fastify.post(
    '/:mediaId/summary',
    {
      schema: {
        params: z.object({
          mediaId: z.string().uuid(),
        }),
        body: z
          .object({
            style: z.enum(['brief', 'detailed', 'bullet-points', 'chapters']).default('brief'),
            maxLength: z.number().positive().optional(),
            focusTopics: z.array(z.string()).optional(),
          })
          .optional(),
        response: {
          404: ErrorResponseSchema,
          200: z.object({
            summary: z.string(),
            style: z.string(),
            wordCount: z.number(),
            topics: z.array(z.string()),
            keyPoints: z.array(z.string()),
          }),
        },
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const { mediaId } = request.params as { mediaId: string };
      const data = (request.body || {}) as any;

      // Get media file with analysis data
      const mediaFile = await media.getById(mediaId);

      if (!mediaFile.analysis?.transcript) {
        return reply.status(404).send({
          error: {
            code: 'TRANSCRIPT_NOT_FOUND',
            message:
              'No transcript available for summary generation. Run transcription analysis first.',
          },
        });
      }

      // TODO: Implement AI-powered summary generation
      // For now, create a basic summary from transcript
      const segments = mediaFile.analysis.transcript.segments || [];
      const fullText = segments.map((s: any) => s.text).join(' ');

      // Extract basic information
      const wordCount = fullText.split(/\s+/).length;
      const duration = mediaFile.metadata.duration || 0;

      let summary = '';
      if (data.style === 'brief') {
        summary = `Video content (${Math.round(duration)}s, ${wordCount} words): ${fullText.substring(0, 200)}${fullText.length > 200 ? '...' : ''}`;
      } else if (data.style === 'bullet-points') {
        summary = `• Duration: ${Math.round(duration)} seconds\n• Word count: ${wordCount}\n• Content preview: ${fullText.substring(0, 150)}${fullText.length > 150 ? '...' : ''}`;
      } else {
        summary = fullText.substring(0, data.maxLength || 500);
      }

      return reply.send({
        summary,
        style: data.style || 'brief',
        wordCount,
        topics: data.focusTopics || [],
        keyPoints: [],
      });
    }
  );

  log.info('Analysis routes registered');
};

export default analysisRoutes;
