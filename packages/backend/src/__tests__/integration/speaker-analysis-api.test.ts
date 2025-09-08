import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll } from '@jest/globals';
import { FastifyInstance } from 'fastify';
import { createTestApp, createMockMediaFile } from '../helpers.js';
import { randomUUID } from 'crypto';

describe('Speaker Analysis API Integration', () => {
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

  describe('Complete Speaker Analysis Workflow', () => {
    it('should handle complete speaker analysis workflow with job flows', async () => {
      const mediaFile = createMockMediaFile({
        id: 'media-123',
        path: '/test/video.mp4',
        metadata: { duration: 120 }
      });

      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);

      // Mock job creation for flow
      mockPrisma.job.create
        .mockResolvedValueOnce({
          id: randomUUID(),
          type: 'EXTRACT',
          status: 'QUEUED',
          payload: { mediaId: 'media-123', extractType: 'audio' },
          priority: 8
        })
        .mockResolvedValueOnce({
          id: 'speaker-job-456', 
          type: 'ANALYZE',
          status: 'QUEUED',
          payload: { mediaId: 'media-123', analysisType: 'speakers' },
          dependsOn: randomUUID(),
          priority: 5
        });

      // 1. Start speaker analysis with automatic audio pre-warming
      const startResponse = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/analyze`,
        payload: {
          types: ['speakers']
        }
      });

      expect(startResponse.statusCode).toBe(202);
      const startData = startResponse.json();
      
      expect(startData.jobId).toBe('speaker-job-456');
      expect(startData.audioPreWarmingJobId).toBe(randomUUID());
      expect(startData.flowId).toBeDefined();
      expect(startData.message).toContain('audio pre-warming using job flow');

      // 2. Check status while processing
      mockPrisma.job.findMany.mockResolvedValue([
        {
          id: 'speaker-job-456',
          type: 'ANALYZE',
          status: 'PROCESSING',
          progress: 45,
          startedAt: new Date(Date.now() - 30000),
          payload: { mediaId: mediaFile.id }
        }
      ]);

      const statusResponse = await app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/speakers`
      });

      expect(statusResponse.statusCode).toBe(202);
      const statusData = statusResponse.json();
      
      expect(statusData.status).toBe('processing');
      expect(statusData.progress).toBe(45);
      expect(statusData.jobId).toBe('speaker-job-456');
      expect(statusData.estimatedSecondsRemaining).toBeGreaterThan(0);

      // 3. Simulate job completion with results
      const completedAnalysis = {
        speakers: [
          {
            id: randomUUID(),
            label: 'Speaker 1',
            totalDuration: 75.2,
            segmentCount: 5,
            averageConfidence: 0.87,
            characteristics: {
              pitch: 'medium',
              pace: 'fast',
              energy: 'high'
            }
          },
          {
            id: randomUUID(), 
            label: 'Speaker 2',
            totalDuration: 44.8,
            segmentCount: 3,
            averageConfidence: 0.82,
            characteristics: {
              pitch: 'low',
              pace: 'medium',
              energy: 'medium'
            }
          }
        ],
        segments: [
          {
            id: randomUUID(),
            speakerId: randomUUID(),
            speakerLabel: 'Speaker 1',
            start: 0.0,
            end: 25.5,
            duration: 25.5,
            confidence: 0.87,
            text: 'Hello everyone, welcome to our presentation today.'
          },
          {
            id: randomUUID(),
            speakerId: randomUUID(),
            speakerLabel: 'Speaker 2', 
            start: 25.5,
            end: 45.2,
            duration: 19.7,
            confidence: 0.82,
            text: 'Thank you for the introduction. Let me start by...'
          }
        ],
        totalDuration: 120.0,
        dominantSpeaker: randomUUID(),
        speakerChangeFrequency: 1.8,
        timeline: [
          {
            timestamp: 0.0,
            speakerId: randomUUID(),
            speakerLabel: 'Speaker 1',
            duration: 25.5,
            text: 'Hello everyone, welcome to our presentation today.'
          },
          {
            timestamp: 25.5,
            speakerId: randomUUID(),
            speakerLabel: 'Speaker 2',
            duration: 19.7,
            text: 'Thank you for the introduction. Let me start by...'
          }
        ]
      };

      mockPrisma.mediaFile.findUnique.mockResolvedValue({
        ...mediaFile,
        analysis: {
          speakers: {
            ...completedAnalysis,
            generatedAt: new Date().toISOString()
          }
        }
      });

      mockPrisma.job.findMany.mockResolvedValue([]); // No active jobs

      // 4. Get completed analysis results
      const resultResponse = await app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/speakers`
      });

      expect(resultResponse.statusCode).toBe(200);
      const resultData = resultResponse.json();
      
      expect(resultData.speakers).toHaveLength(2);
      expect(resultData.segments).toHaveLength(2);
      expect(resultData.totalDuration).toBe(120.0);
      expect(resultData.dominantSpeaker).toBe(randomUUID());
      expect(resultData.timeline).toHaveLength(2);

      // Verify speaker data structure
      const speaker1 = resultData.speakers.find((s: any) => s.id === randomUUID());
      expect(speaker1).toBeDefined();
      expect(speaker1.label).toBe('Speaker 1');
      expect(speaker1.totalDuration).toBe(75.2);
      expect(speaker1.characteristics.pitch).toBe('medium');
    });

    it('should handle different export formats', async () => {
      const mediaFile = createMockMediaFile({
        analysis: {
          speakers: {
            speakers: [
              {
                id: randomUUID(),
                label: 'Speaker 1',
                totalDuration: 60.0,
                segmentCount: 2
              }
            ],
            timeline: [
              {
                timestamp: 0.0,
                speakerId: randomUUID(),
                speakerLabel: 'Speaker 1',
                duration: 30.0,
                text: 'Hello world, this is a test.'
              },
              {
                timestamp: 30.0,
                speakerId: randomUUID(),
                speakerLabel: 'Speaker 1', 
                duration: 30.0,
                text: 'This is the second segment.'
              }
            ]
          }
        }
      });

      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.job.findMany.mockResolvedValue([]);

      // Test CSV export
      const csvResponse = await app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/speakers?format=csv`
      });

      expect(csvResponse.statusCode).toBe(200);
      expect(csvResponse.headers['content-type']).toBe('text/csv; charset=utf-8');
      
      const csvContent = csvResponse.payload;
      expect(csvContent).toContain('Timestamp,Speaker ID,Speaker Label');
      expect(csvContent).toContain('0.000,speaker_0,"Speaker 1"');
      expect(csvContent).toContain('"Hello world, this is a test."');

      // Test VTT export
      const vttResponse = await app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/speakers?format=vtt`
      });

      expect(vttResponse.statusCode).toBe(200);
      expect(vttResponse.headers['content-type']).toBe('text/vtt; charset=utf-8');
      
      const vttContent = vttResponse.payload;
      expect(vttContent).toContain('WEBVTT');
      expect(vttContent).toContain('NOTE Speaker Timeline');
      expect(vttContent).toContain('00:00:00.000 --> 00:00:30.000');
      expect(vttContent).toContain('<v Speaker 1>Hello world, this is a test.</v>');
    });

    it('should handle provider-specific speaker analysis', async () => {
      const mediaFile = createMockMediaFile();

      // Mock job creation for different providers
      mockPrisma.job.create.mockResolvedValue({
        id: 'pyannote-job-123',
        type: 'ANALYZE',
        status: 'QUEUED'
      });

      // Test PyAnnote provider
      const pyannoteResponse = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/speakers/analyze`,
        payload: {
          provider: 'pyannote',
          maxSpeakers: 5,
          minSpeakerDuration: 3.0,
          useTranscription: true
        }
      });

      expect(pyannoteResponse.statusCode).toBe(202);
      const pyannoteData = pyannoteResponse.json();
      
      expect(pyannoteData.jobId).toBe('pyannote-job-123');
      expect(pyannoteData.audioPreWarmingJobId).toBeDefined();
      expect(pyannoteData.flowId).toBeDefined();
      expect(pyannoteData.message).toContain('audio pre-warming flow');

      // Verify job creation with correct payload
      expect(mockPrisma.job.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'ANALYZE',
            payload: expect.objectContaining({
              pythonQueue: 'speaker-analysis'
            })
          })
        })
      );

      // Test SpeechBrain provider
      mockPrisma.job.create.mockResolvedValue({
        id: 'speechbrain-job-456',
        type: 'ANALYZE', 
        status: 'QUEUED'
      });

      const speechbrainResponse = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/speakers/analyze`,
        payload: {
          provider: 'speechbrain',
          confidenceThreshold: 0.8,
          maxSpeakers: 3
        }
      });

      expect(speechbrainResponse.statusCode).toBe(202);
      const speechbrainData = speechbrainResponse.json();
      expect(speechbrainData.jobId).toBe('speechbrain-job-456');
    });

    it('should validate speaker analysis options', async () => {
      const mediaFile = createMockMediaFile();

      // Test invalid options
      const invalidResponse = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/speakers/analyze`,
        payload: {
          provider: 'invalid_provider',
          minSpeakerDuration: -1,
          maxSpeakers: 0,
          confidenceThreshold: 2.0
        }
      });

      expect(invalidResponse.statusCode).toBe(400);

      // Test valid options
      mockPrisma.job.create.mockResolvedValue({
        id: 'valid-job-123',
        type: 'ANALYZE',
        status: 'QUEUED'
      });

      const validResponse = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/speakers/analyze`,
        payload: {
          provider: 'mock',
          minSpeakerDuration: 1.5,
          maxSpeakers: 8,
          confidenceThreshold: 0.75,
          useTranscription: false
        }
      });

      expect(validResponse.statusCode).toBe(202);
    });
  });

  describe('Error Handling', () => {
    it('should handle speaker analysis job failures', async () => {
      const mediaFile = createMockMediaFile();

      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.job.findMany.mockResolvedValue([
        {
          id: 'failed-job-123',
          type: 'ANALYZE',
          status: 'FAILED',
          error: 'PyAnnote model failed to load',
          payload: { mediaId: mediaFile.id }
        }
      ]);

      const response = await app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/speakers`
      });

      // Should still return 404 since no successful analysis exists
      expect(response.statusCode).toBe(404);
      const data = response.json();
      expect(data.status).toBe('not_available');
    });

    it('should handle missing media files', async () => {
      mockPrisma.mediaFile.findUnique.mockResolvedValue(null);

      const response = await app.inject({
        method: 'GET',
        url: `/api/media/non-existent-id/speakers`
      });

      expect(response.statusCode).toBe(404);
    });

    it('should validate UUID format', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/media/invalid-uuid/speakers'
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('Performance and Caching', () => {
    it('should reuse cached audio for multiple analyses', async () => {
      const mediaFile = createMockMediaFile();

      mockPrisma.job.create
        .mockResolvedValueOnce({
          id: 'first-job-123', 
          type: 'ANALYZE',
          status: 'QUEUED'
        })
        .mockResolvedValueOnce({
          id: 'second-job-456',
          type: 'ANALYZE', 
          status: 'QUEUED'
        });

      // First analysis request
      const firstResponse = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/speakers/analyze`,
        payload: { provider: 'pyannote' }
      });

      expect(firstResponse.statusCode).toBe(202);

      // Second analysis request (should reuse cached audio)
      const secondResponse = await app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/speakers/analyze`, 
        payload: { provider: 'speechbrain' }
      });

      expect(secondResponse.statusCode).toBe(202);

      // Both requests should succeed
      expect(mockPrisma.job.create).toHaveBeenCalledTimes(2);
    });

    it('should handle concurrent analysis requests', async () => {
      const mediaFile = createMockMediaFile();

      let jobCounter = 0;
      mockPrisma.job.create.mockImplementation(() => ({
        id: `concurrent-job-${++jobCounter}`,
        type: 'ANALYZE',
        status: 'QUEUED'
      }));

      // Make concurrent requests
      const requests = Array.from({ length: 3 }, (_, i) =>
        app.inject({
          method: 'POST',
          url: `/api/media/${mediaFile.id}/speakers/analyze`,
          payload: { 
            provider: i % 2 === 0 ? 'pyannote' : 'speechbrain'
          }
        })
      );

      const responses = await Promise.all(requests);

      // All requests should succeed
      responses.forEach((response, i) => {
        expect(response.statusCode).toBe(202);
        const data = response.json();
        expect(data.jobId).toBe(`concurrent-job-${i + 1}`);
      });
    });
  });
});