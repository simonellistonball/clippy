import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { FastifyInstance } from 'fastify';
import { createTestApp, createMockMediaFile } from '../helpers.js';
import { randomUUID } from 'crypto';

describe('Media Speaker Analysis Routes', () => {
  let app: FastifyInstance;
  let mockPrisma: any;

  beforeEach(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    mockPrisma = testApp.mockPrisma;
  });

  afterEach(async () => {
    await app?.close();
  });

  describe('GET /api/media/:id/speakers', () => {
    it('should return existing speaker analysis in JSON format', async () => {
      const speakerId = randomUUID();
      const segmentId = randomUUID();
      const mediaFile = createMockMediaFile({
        analysis: {
          speakers: {
            speakers: [
              {
                id: speakerId,
                label: 'Speaker 1',
                totalDuration: 45.5,
                segmentCount: 3,
                averageConfidence: 0.85,
                characteristics: {
                  pitch: 'medium',
                  pace: 'fast',
                  energy: 'high'
                }
              }
            ],
            segments: [
              {
                id: segmentId,
                speakerId: speakerId,
                speakerLabel: 'Speaker 1',
                start: 0,
                end: 15,
                duration: 15,
                confidence: 0.85,
                text: 'Hello, welcome to our presentation'
              }
            ],
            totalDuration: 120,
            dominantSpeaker: speakerId,
            speakerChangeFrequency: 0.5,
            timeline: [
              {
                timestamp: 0,
                speakerId: speakerId,
                speakerLabel: 'Speaker 1',
                duration: 15,
                text: 'Hello, welcome to our presentation'
              }
            ]
          }
        }
      });

      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);

      const response = await app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/speakers`
      });

      expect(response.statusCode).toBe(200);
      const data = response.json();
      
      expect(data.speakers).toHaveLength(1);
      expect(data.speakers[0].id).toBe(speakerId);
      expect(data.speakers[0].totalDuration).toBe(45.5);
      expect(data.segments).toHaveLength(1);
      expect(data.dominantSpeaker).toBe(speakerId);
      expect(data.timeline).toHaveLength(1);
    });

    it('should return speaker analysis in CSV format', async () => {
      const speakerId = randomUUID();
      const mediaFile = createMockMediaFile({
        analysis: {
          speakers: {
            timeline: [
              {
                timestamp: 0,
                speakerId: speakerId,
                speakerLabel: 'Speaker 1',
                duration: 10.5,
                text: 'Hello world'
              }
            ]
          }
        }
      });

      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);

      const response = await app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/speakers?format=csv`
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('text/csv; charset=utf-8');
      
      const csvContent = response.payload;
      expect(csvContent).toContain('Timestamp,Speaker ID,Speaker Label');
      expect(csvContent).toContain(`0.000,${speakerId},"Speaker 1"`);
      expect(csvContent).toContain('"Hello world"');
    });

    it('should return speaker analysis in VTT format', async () => {
      const speakerId = randomUUID();
      const mediaFile = createMockMediaFile({
        analysis: {
          speakers: {
            timeline: [
              {
                timestamp: 0,
                speakerId: speakerId,
                speakerLabel: 'Speaker 1',
                duration: 10.5,
                text: 'Hello world'
              }
            ]
          }
        }
      });

      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);

      const response = await app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/speakers?format=vtt`
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('text/vtt; charset=utf-8');
      
      const vttContent = response.payload;
      expect(vttContent).toContain('WEBVTT');
      expect(vttContent).toContain('NOTE Speaker Timeline');
      expect(vttContent).toContain('00:00:00.000 --> 00:00:10.500');
      expect(vttContent).toContain('<v Speaker 1>Hello world</v>');
    });

    it('should return 404 when no speaker analysis exists', async () => {
      const mediaFile = createMockMediaFile({
        analysis: null
      });

      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.job.findMany.mockResolvedValue([]); // No active jobs

      const response = await app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/speakers`
      });

      expect(response.statusCode).toBe(404);
      const data = response.json();
      expect(data.status).toBe('not_available');
      expect(data.message).toContain('No speaker analysis available');
      expect(data.suggestion).toContain('POST /api/media');
    });

    it('should return 202 when speaker analysis is in progress', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      
      // Mock active job
      const jobId = randomUUID();
      mockPrisma.job.findMany.mockResolvedValue([{
        id: jobId,
        type: 'ANALYZE',
        status: 'PROCESSING',
        progress: 45,
        startedAt: new Date(Date.now() - 30000), // Started 30 seconds ago
        payload: { mediaId: mediaFile.id }
      }]);

      const response = await app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/speakers`
      });

      expect(response.statusCode).toBe(202);
      const data = response.json();
      expect(data.status).toBe('processing');
      expect(data.progress).toBe(45);
      expect(data.jobId).toBe(jobId);
      expect(data.estimatedSecondsRemaining).toBeGreaterThan(0);
      expect(data.checkAgainInSeconds).toBeGreaterThan(0);
    });

    it('should validate UUID format for media ID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/media/invalid-uuid/speakers'
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('POST /api/media/:id/speakers/analyze', () => {
    it('should start speaker analysis with default options', async () => {
      const mediaFile = createMockMediaFile();
      const jobId = randomUUID();
      mockPrisma.job.create.mockResolvedValue({
        id: jobId,
        type: 'ANALYZE',
        status: 'QUEUED'
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/speakers/analyze`,
        payload: {}
      });

      expect(response.statusCode).toBe(202);
      const data = response.json();
      expect(data.jobId).toBe(jobId);
      expect(data.message).toContain('Speaker analysis job queued successfully');

      // Verify job was queued with correct parameters
      expect(mockPrisma.job.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'ANALYZE',
            payload: expect.objectContaining({
              mediaId: mediaFile.id,
              analysisType: 'speakers',
              options: expect.objectContaining({
                provider: 'mock',
                minSpeakerDuration: 2.0,
                confidenceThreshold: 0.7,
                maxSpeakers: 10,
                useTranscription: true
              })
            })
          })
        })
      );
    });

    it('should start speaker analysis with custom options', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.job.create.mockResolvedValue({
        id: randomUUID(),
        type: 'ANALYZE',
        status: 'QUEUED'
      });

      const customOptions = {
        provider: 'mock',
        minSpeakerDuration: 5.0,
        confidenceThreshold: 0.8,
        maxSpeakers: 3,
        useTranscription: false
      };

      const response = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/speakers/analyze`,
        payload: customOptions
      });

      expect(response.statusCode).toBe(202);
      const data = response.json();
      expect(data.jobId).toBe(randomUUID());

      // Verify custom options were passed through
      expect(mockPrisma.job.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            payload: expect.objectContaining({
              options: expect.objectContaining(customOptions)
            })
          })
        })
      );
    });

    it('should validate speaker analysis options', async () => {
      const mediaFile = createMockMediaFile();

      const invalidOptions = {
        minSpeakerDuration: -1, // Should be >= 0
        confidenceThreshold: 1.5, // Should be <= 1
        maxSpeakers: 0 // Should be >= 1
      };

      const response = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/speakers/analyze`,
        payload: invalidOptions
      });

      expect(response.statusCode).toBe(400);
    });

    it('should validate UUID format for media ID', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/media/invalid-uuid/speakers/analyze',
        payload: {}
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('Integration with existing analysis endpoint', () => {
    it('should automatically pre-warm audio for speaker analysis', async () => {
      const mediaFile = createMockMediaFile();
      
      // Mock job creation for both audio extraction and analysis
      mockPrisma.job.create
        .mockResolvedValueOnce({
          id: randomUUID(),
          type: 'EXTRACT',
          status: 'QUEUED'
        })
        .mockResolvedValueOnce({
          id: randomUUID(),
          type: 'ANALYZE',
          status: 'QUEUED'
        });

      const response = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/analyze`,
        payload: {
          types: ['speakers']
        }
      });

      expect(response.statusCode).toBe(202);
      const data = response.json();
      
      expect(data.audioPreWarmingJobId).toBe(randomUUID());
      expect(data.jobId).toBe(randomUUID());
      expect(data.message).toContain('Analysis queued with audio pre-warming');

      // Verify audio extraction job was created first
      expect(mockPrisma.job.create).toHaveBeenNthCalledWith(1,
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'EXTRACT',
            payload: expect.objectContaining({
              mediaId: mediaFile.id,
              extractType: 'audio'
            }),
            priority: 8 // High priority for pre-warming
          })
        })
      );

      // Verify analysis job depends on audio extraction
      expect(mockPrisma.job.create).toHaveBeenNthCalledWith(2,
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'ANALYZE',
            dependsOn: randomUUID()
          })
        })
      );
    });

    it('should not pre-warm audio for non-audio analysis types', async () => {
      const mediaFile = createMockMediaFile();
      
      mockPrisma.job.create.mockResolvedValue({
        id: randomUUID(),
        type: 'ANALYZE',
        status: 'QUEUED'
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/analyze`,
        payload: {
          types: ['scenes'] // Non-audio analysis type
        }
      });

      expect(response.statusCode).toBe(202);
      const data = response.json();
      
      expect(data.audioPreWarmingJobId).toBeNull();
      expect(data.message).toContain('Analysis queued');

      // Should only create one job (no audio pre-warming)
      expect(mockPrisma.job.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('POST /api/media/:id/extract/audio', () => {
    it('should start audio extraction with default formats', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.job.create.mockResolvedValue({
        id: randomUUID(),
        type: 'EXTRACT',
        status: 'QUEUED'
      });

      const response = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/extract/audio`,
        payload: {}
      });

      expect(response.statusCode).toBe(202);
      const data = response.json();
      expect(data.jobId).toBe(randomUUID());
      expect(data.message).toContain('Audio extraction job queued successfully');

      expect(mockPrisma.job.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'EXTRACT',
            payload: expect.objectContaining({
              mediaId: mediaFile.id,
              extractType: 'audio'
            }),
            priority: 6
          })
        })
      );
    });

    it('should start audio extraction with custom formats', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.job.create.mockResolvedValue({
        id: randomUUID(),
        type: 'EXTRACT',
        status: 'QUEUED'
      });

      const customFormats = [
        { format: 'wav', sampleRate: 44100, channels: 2 },
        { format: 'mp3', sampleRate: 22050, channels: 1 }
      ];

      const response = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/extract/audio`,
        payload: { formats: customFormats }
      });

      expect(response.statusCode).toBe(202);
      
      expect(mockPrisma.job.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            payload: expect.objectContaining({
              options: expect.objectContaining({
                formats: customFormats
              })
            })
          })
        })
      );
    });
  });
});