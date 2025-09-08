import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  ImportMediaSchema,
  AnalysisOptionsSchema,
  SearchTranscriptsSchema,
  MediaFileResponseSchema,
  PaginatedMediaResponseSchema,
  AnalysisJobResponseSchema,
  SearchTranscriptsResponseSchema,
  ErrorResponseSchema,
  JobType,
} from '@clippy/shared';
import { Job } from 'bullmq';

const mediaRoutes: FastifyPluginAsync = async function (fastify) {
  const { log } = fastify;

  // Import media file
  fastify.post(
    '/import',
    {
      schema: {
        body: ImportMediaSchema,
        response: {
          201: MediaFileResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const data = ImportMediaSchema.parse(request.body);

      const result = await media.import(data.path, data.projectId, {
        type: data.type,
        analyze: data.analyze,
        generateProxy: data.generateProxy,
      });

      return reply.status(201).send(result);
    }
  );

  // Upload media file (multipart)
  fastify.post(
    '/upload',
    {
      schema: {
        response: {
          400: ErrorResponseSchema,
          201: MediaFileResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { media } = request.services;

      const data = await request.file();
      if (!data) {
        return reply.status(400).send({
          error: {
            code: 'NO_FILE_UPLOADED',
            message: 'No file was uploaded',
          },
        });
      }

      // Save uploaded file and import
      const result = await media.uploadAndImport(data, {
        projectId: request.query.projectId as string,
        analyze: request.query.analyze === 'true',
        generateProxy: request.query.generateProxy !== 'false',
      });

      return reply.status(201).send(result);
    }
  );

  // List media files
  fastify.get(
    '/',
    {
      schema: {
        response: {
          200: PaginatedMediaResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const query = request.query as any;

      const result = await media.list({
        projectId: query.projectId,
        type: query.type,
        hasTranscript: query.hasTranscript,
        page: query.page || 1,
        limit: query.limit || 20,
      });

      return reply.send(result);
    }
  );

  // Get media file details
  fastify.get(
    '/:id',
    {
      schema: {
        params: z.object({
          id: z.string().uuid(),
        }),
        response: {
          200: MediaFileResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const { id } = request.params as { id: string };

      const result = await media.getById(id);
      return reply.send(result);
    }
  );

  // Start media analysis
  fastify.post(
    '/:id/analyze',
    {
      schema: {
        params: z.object({
          id: z.string().uuid(),
        }),
        body: AnalysisOptionsSchema,
        response: {
          202: AnalysisJobResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { media, jobQueue } = request.services;
      const { id } = request.params as { id: string };
      const options = AnalysisOptionsSchema.parse(request.body);

      // Check if this analysis needs audio (transcription or speaker analysis)
      const needsAudio = options.types?.some(type => ['transcript', 'speakers'].includes(type));

      if (needsAudio) {
        // Use job flow to ensure audio is extracted first
        const result = await jobQueue.enqueueWithFlow(
          JobType.ANALYZE,
          {
            mediaId: id,
            analysisType: options.types?.includes('speakers') ? 'speakers' : 'general',
            options: options,
          },
          {
            priority: 5,
            requiresAudio: true,
            audioFormats: [
              // Standard formats for both transcription and speaker analysis
              { format: 'wav', sampleRate: 16000, channels: 1 },
              { format: 'wav', sampleRate: 44100, channels: 1 },
            ],
          }
        );

        return reply.status(202).send({
          jobId: result.jobId,
          audioPreWarmingJobId: result.audioJobId,
          flowId: result.flowId,
          message: 'Analysis queued with audio pre-warming using job flow',
        });
      } else {
        // Regular analysis job for non-audio analysis
        const jobId = await media.startAnalysis(id, options);
        return reply.status(202).send({
          jobId,
          message: 'Analysis queued',
        });
      }
    }
  );

  // Pre-warm audio extraction for a media file
  fastify.post(
    '/:id/extract/audio',
    {
      schema: {
        params: z.object({
          id: z.string().uuid(),
        }),
        body: z
          .object({
            formats: z
              .array(
                z.object({
                  format: z.enum(['wav', 'mp3']).optional().default('wav'),
                  sampleRate: z.number().optional().default(16000),
                  channels: z.number().optional().default(1),
                })
              )
              .optional(),
          })
          .optional()
          .default({}),
        response: {
          202: z.object({
            jobId: z.string().uuid(),
            message: z.string(),
          }),
        },
      },
    },
    async (request, reply) => {
      const { jobQueue } = request.services;
      const { id } = request.params as { id: string };
      const { formats } = (request.body as any) || {};

      // Start audio extraction job
      const jobId = await jobQueue.enqueue(
        JobType.EXTRACT,
        {
          mediaId: id,
          extractType: 'audio',
          options: { formats },
        },
        6
      ); // Medium-high priority

      return reply.status(202).send({
        jobId,
        message: 'Audio extraction job queued successfully',
      });
    }
  );

  // Get media thumbnail
  fastify.get(
    '/:id/thumbnail',
    {
      schema: {
        params: z.object({
          id: z.string().uuid(),
        }),
        querystring: z.object({
          timestamp: z.number().min(0).optional(),
          width: z.number().int().min(1).max(1920).optional().default(320),
          height: z.number().int().min(1).max(1080).optional().default(180),
        }),
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const { id } = request.params as { id: string };
      const query = request.query as any;

      const thumbnail = await media.generateThumbnail(id, {
        timestamp: query.timestamp,
        width: query.width || 320,
        height: query.height || 180,
      });

      reply.type('image/jpeg');
      return reply.send(thumbnail);
    }
  );

  // Stream media file (proxy or original)
  fastify.get(
    '/:id/stream',
    {
      schema: {
        params: z.object({
          id: z.string().uuid(),
        }),
        querystring: z.object({
          quality: z.enum(['proxy', 'original']).optional().default('proxy'),
        }),
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const { id } = request.params as { id: string };
      const { quality = 'proxy' } = request.query as any;

      const stream = await media.getStream(id, quality);

      reply.type(stream.mimeType);
      reply.header('Content-Length', stream.size);
      reply.header('Accept-Ranges', 'bytes');

      return reply.send(stream.stream);
    }
  );

  // Get media transcript
  fastify.get(
    '/:id/transcript',
    {
      schema: {
        params: z.object({
          id: z.string().uuid(),
        }),
        querystring: z.object({
          format: z.enum(['json', 'text', 'vtt', 'srt']).optional().default('json'),
        }),
      },
    },
    async (request, reply) => {
      const { media, jobQueue } = request.services;
      const { id } = request.params as { id: string };
      const { format } = request.query as any;

      // Import transcription service
      const { TranscriptionService } = await import('../../services/transcription.service.js');
      const transcriptionService = new TranscriptionService({
        prisma: request.services.project.prisma,
        events: request.services.project.events,
      });

      // First check if transcription already exists
      const existingTranscription = await transcriptionService.getTranscription(id);

      if (existingTranscription) {
        // Transcription is ready - return it in requested format
        if (format === 'json') {
          return reply.send(existingTranscription);
        } else {
          const content = await transcriptionService.exportTranscript(id, format);
          const mimeTypes = {
            text: 'text/plain',
            vtt: 'text/vtt',
            srt: 'application/x-subrip',
          };

          reply.type(mimeTypes[format] || 'text/plain');
          return reply.send(content);
        }
      }

      // Check for active transcription jobs
      const activeJobs = await request.services.project.prisma.job.findMany({
        where: {
          type: 'TRANSCRIBE',
          status: {
            in: ['QUEUED', 'PROCESSING'],
          },
          payload: {
            path: ['mediaId'],
            equals: id,
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      if (activeJobs.length > 0) {
        const job = activeJobs[0];
        const progress = job.progress || 0;

        // Estimate completion time based on progress
        let estimatedSecondsRemaining = null;
        let checkAgainIn = 30; // Default check interval

        if (progress > 0 && job.startedAt) {
          const elapsedMs = Date.now() - job.startedAt.getTime();
          const estimatedTotalMs = (elapsedMs / progress) * 100;
          estimatedSecondsRemaining = Math.ceil((estimatedTotalMs - elapsedMs) / 1000);
          checkAgainIn = Math.min(Math.max(estimatedSecondsRemaining / 3, 10), 60);
        }

        return reply.status(202).send({
          status: 'processing',
          progress: progress,
          message:
            progress > 0
              ? `Transcription in progress: ${progress}% complete`
              : 'Transcription queued and will begin shortly',
          estimatedSecondsRemaining,
          checkAgainInSeconds: Math.ceil(checkAgainIn),
          jobId: job.id,
          jobStatus: job.status,
        });
      }

      // No transcription and no active jobs - transcription hasn't been started
      return reply.status(404).send({
        status: 'not_available',
        message:
          'No transcription available for this media file. Start transcription by analyzing the media.',
        suggestion: `POST /api/media/${id}/analyze with {"types": ["transcript"]}`,
      });
    }
  );

  // Get media speaker analysis
  fastify.get(
    '/:id/speakers',
    {
      schema: {
        params: z.object({
          id: z.string().uuid(),
        }),
        querystring: z.object({
          format: z.enum(['json', 'csv', 'vtt']).optional().default('json'),
        }),
      },
    },
    async (request, reply) => {
      const { media, jobQueue } = request.services;
      const { id } = request.params as { id: string };
      const { format } = request.query as any;

      // Import speaker analysis service
      const { SpeakerAnalysisService } = await import('../../services/speaker-analysis.service.js');
      const speakerService = new SpeakerAnalysisService({
        prisma: request.services.project.prisma,
        events: request.services.project.events,
      });

      // First check if speaker analysis already exists
      const existingSpeakerAnalysis = await speakerService.getSpeakerAnalysis(id);

      if (existingSpeakerAnalysis) {
        // Speaker analysis is ready - return it in requested format
        if (format === 'json') {
          return reply.send(existingSpeakerAnalysis);
        } else {
          const content = await speakerService.exportSpeakerTimeline(id, format);
          const mimeTypes = {
            csv: 'text/csv',
            vtt: 'text/vtt',
          };

          reply.type(mimeTypes[format] || 'text/plain');
          return reply.send(content);
        }
      }

      // Check for active speaker analysis jobs
      const activeJobs = await request.services.project.prisma.job.findMany({
        where: {
          type: 'ANALYZE',
          status: {
            in: ['QUEUED', 'PROCESSING'],
          },
          payload: {
            path: ['mediaId'],
            equals: id,
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      if (activeJobs.length > 0) {
        const job = activeJobs[0];
        const progress = job.progress || 0;

        // Estimate completion time based on progress
        let estimatedSecondsRemaining = null;
        let checkAgainIn = 30; // Default check interval

        if (progress > 0 && job.startedAt) {
          const elapsedMs = Date.now() - job.startedAt.getTime();
          const estimatedTotalMs = (elapsedMs / progress) * 100;
          estimatedSecondsRemaining = Math.ceil((estimatedTotalMs - elapsedMs) / 1000);
          checkAgainIn = Math.min(Math.max(estimatedSecondsRemaining / 3, 10), 60);
        }

        return reply.status(202).send({
          status: 'processing',
          progress: progress,
          message:
            progress > 0
              ? `Speaker analysis in progress: ${progress}% complete`
              : 'Speaker analysis queued and will begin shortly',
          estimatedSecondsRemaining,
          checkAgainInSeconds: Math.ceil(checkAgainIn),
          jobId: job.id,
          jobStatus: job.status,
        });
      }

      // No speaker analysis and no active jobs - analysis hasn't been started
      return reply.status(404).send({
        status: 'not_available',
        message:
          'No speaker analysis available for this media file. Start analysis by analyzing the media.',
        suggestion: `POST /api/media/${id}/analyze with {"types": ["speakers"]}`,
      });
    }
  );

  // Start speaker analysis specifically
  fastify.post(
    '/:id/speakers/analyze',
    {
      schema: {
        params: z.object({
          id: z.string().uuid(),
        }),
        body: z
          .object({
            provider: z.enum(['mock', 'pyannote', 'speechbrain']).optional().default('mock'),
            minSpeakerDuration: z.number().min(0).optional().default(2.0),
            confidenceThreshold: z.number().min(0).max(1).optional().default(0.7),
            maxSpeakers: z.number().int().min(1).max(20).optional().default(10),
            useTranscription: z.boolean().optional().default(true),
          })
          .optional()
          .default({}),
        response: {
          202: z.object({
            jobId: z.string().uuid(),
            message: z.string(),
          }),
        },
      },
    },
    async (request, reply) => {
      const { jobQueue } = request.services;
      const { id } = request.params as { id: string };
      const options = (request.body as any) || {};

      // Use job flow to ensure audio is extracted first for speaker analysis
      const result = await jobQueue.enqueueWithFlow(
        JobType.ANALYZE,
        {
          mediaId: id,
          analysisType: 'speakers',
          options,
        },
        {
          priority: 5,
          requiresAudio: true,
          audioFormats: [
            // High quality audio for speaker analysis
            { format: 'wav', sampleRate: 44100, channels: 1 },
            // Standard quality for backup
            { format: 'wav', sampleRate: 16000, channels: 1 },
          ],
        }
      );

      return reply.status(202).send({
        jobId: result.jobId,
        audioPreWarmingJobId: result.audioJobId,
        flowId: result.flowId,
        message: 'Speaker analysis job queued with audio pre-warming flow',
      });
    }
  );

  // Search transcripts
  fastify.get(
    '/search/transcripts',
    {
      schema: {
        querystring: SearchTranscriptsSchema,
        response: {
          200: SearchTranscriptsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const options = SearchTranscriptsSchema.parse(request.query);

      // Import transcription service for search
      const { TranscriptionService } = await import('../../services/transcription.service.js');
      const transcriptionService = new TranscriptionService({
        prisma: request.services.project.prisma,
        events: request.services.project.events,
      });

      const results = await transcriptionService.searchTranscripts(options.query, {
        projectId: options.projectId,
      });

      return reply.send({
        query: options.query,
        results: results.map(result => ({
          id: result.mediaId,
          mediaFileId: result.mediaId,
          text: result.segments.map(s => s.text).join(' '),
          segments: result.segments,
          projectName: result.projectName,
        })),
      });
    }
  );

  // Delete media file
  fastify.delete(
    '/:id',
    {
      schema: {
        params: z.object({
          id: z.string().uuid(),
        }),
      },
    },
    async (request, reply) => {
      const { media } = request.services;
      const { id } = request.params as { id: string };

      await media.delete(id);
      return reply.status(204).send();
    }
  );

  log.info('Media routes registered');
};

export default mediaRoutes;
