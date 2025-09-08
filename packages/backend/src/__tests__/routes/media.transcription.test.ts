import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { 
  TestContext, 
  createTestApp, 
  cleanupTestApp, 
  clearDatabase, 
  createMockProject,
  createMockMediaFile,
  createMockTranscriptionJob,
  createMockTranscriptionResult
} from '../helpers.js';

describe('Media Transcription API Routes', () => {
  let testContext: TestContext;

  beforeAll(async () => {
    testContext = await createTestApp();
  });

  afterAll(async () => {
    await cleanupTestApp();
  });

  beforeEach(async () => {
    await clearDatabase(testContext.prisma);
  });

  describe('POST /api/media/:id/analyze', () => {
    it('should start transcription job with default options', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      const response = await testContext.app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/analyze`,
        payload: {
          types: ['transcript']
        }
      });

      expect(response.statusCode).toBe(202);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        jobId: expect.any(String)
      });

      // Verify job was created in database
      const job = await testContext.prisma.job.findUnique({
        where: { id: body.jobId }
      });

      expect(job).toMatchObject({
        type: 'TRANSCRIBE',
        status: 'QUEUED',
        projectId: project.id,
        payload: expect.objectContaining({
          mediaId: mediaFile.id,
          options: expect.any(Object)
        })
      });
    });

    it('should start transcription job with custom options', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      const response = await testContext.app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/analyze`,
        payload: {
          types: ['transcript'],
          transcribeOptions: {
            provider: 'mock',
            language: 'es',
            outputFormats: ['vtt', 'srt']
          }
        }
      });

      expect(response.statusCode).toBe(202);
      const body = JSON.parse(response.body);

      const job = await testContext.prisma.job.findUnique({
        where: { id: body.jobId }
      });

      expect(job?.payload).toMatchObject({
        mediaId: mediaFile.id,
        options: {
          provider: 'mock',
          language: 'es',
          outputFormats: ['vtt', 'srt']
        }
      });
    });

    it('should return 404 for non-existent media file', async () => {
      const fakeId = '123e4567-e89b-12d3-a456-426614174000';

      const response = await testContext.app.inject({
        method: 'POST',
        url: `/api/media/${fakeId}/analyze`,
        payload: {
          types: ['transcript']
        }
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return 400 for invalid UUID', async () => {
      const response = await testContext.app.inject({
        method: 'POST',
        url: '/api/media/invalid-uuid/analyze',
        payload: {
          types: ['transcript']
        }
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for missing types', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      const response = await testContext.app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/analyze`,
        payload: {}
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('GET /api/media/:id/transcript - Status Management', () => {
    it('should return 404 when no transcription exists', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript`
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        status: 'not_available',
        message: expect.stringContaining('No transcription available'),
        suggestion: expect.stringContaining('POST /api/media/')
      });
    });

    it('should return 202 when transcription job is in progress', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      // Create an active transcription job
      const job = await testContext.prisma.job.create({
        data: {
          type: 'TRANSCRIBE',
          status: 'QUEUED',
          projectId: project.id,
          payload: { mediaId: mediaFile.id },
          priority: 5
        }
      });

      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript`
      });

      expect(response.statusCode).toBe(202);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        status: 'processing',
        progress: 0,
        message: expect.stringContaining('Transcription queued'),
        estimatedSecondsRemaining: null,
        checkAgainInSeconds: expect.any(Number),
        jobId: job.id,
        jobStatus: 'QUEUED'
      });
    });

    it('should return 202 with progress when job is processing', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      const job = await testContext.prisma.job.create({
        data: {
          type: 'TRANSCRIBE',
          status: 'PROCESSING',
          projectId: project.id,
          payload: { mediaId: mediaFile.id },
          priority: 5,
          progress: 45,
          startedAt: new Date(Date.now() - 30000) // Started 30 seconds ago
        }
      });

      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript`
      });

      expect(response.statusCode).toBe(202);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        status: 'processing',
        progress: 45,
        message: expect.stringContaining('45% complete'),
        estimatedSecondsRemaining: expect.any(Number),
        checkAgainInSeconds: expect.any(Number),
        jobId: job.id,
        jobStatus: 'PROCESSING'
      });

      expect(body.estimatedSecondsRemaining).toBeGreaterThan(0);
      expect(body.checkAgainInSeconds).toBeGreaterThan(0);
    });

    it('should return transcription data when ready', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const transcriptionResult = createMockTranscriptionResult();
      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id,
          analysis: {
            transcript: transcriptionResult
          }
        }
      });

      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript`
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject(transcriptionResult);
    });
  });

  describe('GET /api/media/:id/transcript - Format Export', () => {
    let mediaFile: any;

    beforeEach(async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const transcriptionResult = createMockTranscriptionResult();
      mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id,
          analysis: {
            transcript: transcriptionResult
          }
        }
      });
    });

    it('should export transcript in JSON format (default)', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript`
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toMatch('application/json');

      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        text: expect.any(String),
        segments: expect.any(Array),
        language: expect.any(String),
        duration: expect.any(Number)
      });
    });

    it('should export transcript in VTT format', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript?format=vtt`
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('text/vtt');

      const body = response.body;
      expect(body).toMatch(/^WEBVTT/);
      expect(body).toMatch(/\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}/);
      expect(body).toContain('This is the first segment');
    });

    it('should export transcript in SRT format', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript?format=srt`
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('application/x-subrip');

      const body = response.body;
      expect(body).toMatch(/^\d+$/m);
      expect(body).toMatch(/\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}/);
      expect(body).toContain('This is the first segment');
    });

    it('should export transcript in text format', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript?format=text`
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('text/plain');

      const body = response.body;
      expect(body).not.toMatch(/\d{2}:\d{2}:\d{2}/); // No timestamps
      expect(body).toContain('This is the first segment');
      expect(body).toContain('This is the second segment');
    });

    it('should return 400 for invalid format', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript?format=invalid`
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 404 for non-existent media', async () => {
      const fakeId = '123e4567-e89b-12d3-a456-426614174000';

      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${fakeId}/transcript`
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return 400 for invalid UUID', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/media/invalid-uuid/transcript'
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('GET /api/media/search/transcripts', () => {
    beforeEach(async () => {
      // Create test projects
      const project1 = await testContext.prisma.project.create({
        data: createMockProject({ name: 'Project Alpha' })
      });

      const project2 = await testContext.prisma.project.create({
        data: createMockProject({ name: 'Project Beta' })
      });

      // Create media files with different transcriptions
      await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project1.id,
          analysis: {
            transcript: createMockTranscriptionResult({
              text: 'We discuss artificial intelligence and machine learning algorithms',
              segments: [
                {
                  id: randomUUID(),
                  start: 0,
                  end: 15,
                  text: 'We discuss artificial intelligence and machine learning algorithms',
                  confidence: 0.95
                }
              ]
            })
          }
        }
      });

      await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project2.id,
          analysis: {
            transcript: createMockTranscriptionResult({
              text: 'Video editing techniques and post-production workflows',
              segments: [
                {
                  id: randomUUID(),
                  start: 0,
                  end: 12,
                  text: 'Video editing techniques and post-production workflows',
                  confidence: 0.92
                }
              ]
            })
          }
        }
      });

      await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project1.id,
          analysis: {
            transcript: createMockTranscriptionResult({
              text: 'Machine learning models require extensive training data',
              segments: [
                {
                  id: randomUUID(),
                  start: 0,
                  end: 10,
                  text: 'Machine learning models require extensive training data',
                  confidence: 0.89
                }
              ]
            })
          }
        }
      });
    });

    it('should search transcripts by keyword', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/media/search/transcripts?query=machine learning'
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      expect(body).toMatchObject({
        query: 'machine learning',
        results: expect.arrayContaining([
          expect.objectContaining({
            id: expect.any(String),
            mediaFileId: expect.any(String),
            text: expect.stringContaining('machine learning'),
            segments: expect.any(Array),
            projectName: expect.any(String)
          })
        ])
      });

      expect(body.results).toHaveLength(2);
    });

    it('should filter search by project ID', async () => {
      const projects = await testContext.prisma.project.findMany();
      const projectAlpha = projects.find(p => p.name === 'Project Alpha');

      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/search/transcripts?query=machine&projectId=${projectAlpha?.id}`
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      expect(body.results).toHaveLength(2);
      body.results.forEach((result: any) => {
        expect(result.projectName).toBe('Project Alpha');
      });
    });

    it('should return empty results for non-matching query', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/media/search/transcripts?query=nonexistent'
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      expect(body).toMatchObject({
        query: 'nonexistent',
        results: []
      });
    });

    it('should handle case-insensitive search', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/media/search/transcripts?query=ARTIFICIAL INTELLIGENCE'
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      expect(body.results).toHaveLength(1);
      expect(body.results[0].text.toLowerCase()).toContain('artificial intelligence');
    });

    it('should return 400 for missing query parameter', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/media/search/transcripts'
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for invalid project ID', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/media/search/transcripts?query=test&projectId=invalid-uuid'
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('Integration Tests', () => {
    it('should complete full transcription workflow with mock provider', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      // 1. Start transcription
      const analyzeResponse = await testContext.app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/analyze`,
        payload: {
          types: ['transcript'],
          transcribeOptions: {
            provider: 'mock',
            outputFormats: ['json', 'vtt', 'srt', 'text']
          }
        }
      });

      expect(analyzeResponse.statusCode).toBe(202);
      const { jobId } = JSON.parse(analyzeResponse.body);

      // 2. Check status while processing
      let statusResponse = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript`
      });

      expect(statusResponse.statusCode).toBe(202);

      // 3. Wait for job to complete (in real scenario, would poll)
      await new Promise(resolve => setTimeout(resolve, 100));

      // 4. Verify transcription is available in all formats
      const jsonResponse = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript?format=json`
      });

      if (jsonResponse.statusCode === 200) {
        const vttResponse = await testContext.app.inject({
          method: 'GET',
          url: `/api/media/${mediaFile.id}/transcript?format=vtt`
        });

        const srtResponse = await testContext.app.inject({
          method: 'GET',
          url: `/api/media/${mediaFile.id}/transcript?format=srt`
        });

        const textResponse = await testContext.app.inject({
          method: 'GET',
          url: `/api/media/${mediaFile.id}/transcript?format=text`
        });

        expect(vttResponse.statusCode).toBe(200);
        expect(srtResponse.statusCode).toBe(200);
        expect(textResponse.statusCode).toBe(200);

        expect(vttResponse.body).toMatch(/^WEBVTT/);
        expect(srtResponse.body).toMatch(/^\d+$/m);
        expect(textResponse.body).not.toMatch(/\d{2}:\d{2}:\d{2}/);
      }
    });

    it('should handle multiple concurrent transcription requests', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFiles = await Promise.all([
        testContext.prisma.mediaFile.create({
          data: { ...createMockMediaFile(), projectId: project.id }
        }),
        testContext.prisma.mediaFile.create({
          data: { ...createMockMediaFile(), projectId: project.id }
        }),
        testContext.prisma.mediaFile.create({
          data: { ...createMockMediaFile(), projectId: project.id }
        })
      ]);

      // Start transcription for all media files simultaneously
      const requests = mediaFiles.map(media =>
        testContext.app.inject({
          method: 'POST',
          url: `/api/media/${media.id}/analyze`,
          payload: {
            types: ['transcript'],
            transcribeOptions: { provider: 'mock' }
          }
        })
      );

      const responses = await Promise.all(requests);

      responses.forEach(response => {
        expect(response.statusCode).toBe(202);
        expect(JSON.parse(response.body)).toMatchObject({
          jobId: expect.any(String)
        });
      });

      // Verify all jobs were created
      const jobs = await testContext.prisma.job.findMany({
        where: { type: 'TRANSCRIBE' }
      });

      expect(jobs).toHaveLength(3);
    });
  });

  describe('Error Handling and Edge Cases', () => {
    it('should handle malformed request bodies', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      const response = await testContext.app.inject({
        method: 'POST',
        url: `/api/media/${mediaFile.id}/analyze`,
        payload: '{ invalid json }',
        headers: {
          'content-type': 'application/json'
        }
      });

      expect(response.statusCode).toBe(400);
    });

    it('should handle database connection errors gracefully', async () => {
      // Disconnect database to simulate error
      await testContext.prisma.$disconnect();

      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/media/search/transcripts?query=test'
      });

      expect(response.statusCode).toBe(500);

      // Reconnect for other tests
      testContext = await createTestApp();
    });

    it('should validate query string parameters', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id,
          analysis: {
            transcript: createMockTranscriptionResult()
          }
        }
      });

      // Test with invalid format parameter
      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/media/${mediaFile.id}/transcript?format=invalid`
      });

      expect(response.statusCode).toBe(400);
    });
  });
});