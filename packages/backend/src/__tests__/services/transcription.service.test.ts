import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { TranscriptionService } from '../../services/transcription.service.js';
import { 
  TestContext, 
  createTestApp, 
  cleanupTestApp, 
  clearDatabase, 
  createMockProject,
  createMockMediaFile,
  createMockTranscriptionResult
} from '../helpers.js';

describe('TranscriptionService', () => {
  let testContext: TestContext;
  let transcriptionService: TranscriptionService;

  beforeAll(async () => {
    testContext = await createTestApp();
    transcriptionService = new TranscriptionService({
      prisma: testContext.prisma,
      events: testContext.container.events
    });
  });

  afterAll(async () => {
    await cleanupTestApp();
  });

  beforeEach(async () => {
    await clearDatabase(testContext.prisma);
    jest.clearAllMocks();
  });

  describe('Mock Provider', () => {
    it('should create mock transcription for test media', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      const result = await transcriptionService.transcribe(mediaFile.id, {
        provider: 'mock',
        outputFormats: ['json', 'vtt', 'srt', 'text']
      });

      expect(result).toMatchObject({
        text: expect.any(String),
        segments: expect.arrayContaining([
          expect.objectContaining({
            id: expect.any(Number),
            start: expect.any(Number),
            end: expect.any(Number),
            text: expect.any(String),
            confidence: expect.any(Number)
          })
        ]),
        language: 'en',
        duration: expect.any(Number)
      });

      expect(result.segments.length).toBeGreaterThan(0);
      expect(result.text).toBe(result.segments.map(s => s.text).join(' '));
    });

    it('should create mock transcription with custom duration', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile({
            metadata: { duration: 60 }
          }),
          projectId: project.id
        }
      });

      const result = await transcriptionService.transcribe(mediaFile.id, {
        provider: 'mock',
        blockDuration: 10
      });

      expect(result.duration).toBe(60);
      expect(result.segments.length).toBe(6); // 60 seconds / 10 second segments
      expect(result.segments[0].end).toBe(10);
      expect(result.segments[5].end).toBe(60);
    });

    it('should save mock transcription to database', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      await transcriptionService.transcribe(mediaFile.id, {
        provider: 'mock'
      });

      const updatedMedia = await testContext.prisma.mediaFile.findUnique({
        where: { id: mediaFile.id }
      });

      expect(updatedMedia?.analysis).toMatchObject({
        transcript: {
          text: expect.any(String),
          segments: expect.any(Array),
          language: 'en',
          duration: expect.any(Number),
          generatedAt: expect.any(String),
          outputs: ['json']
        }
      });
    });
  });

  describe('getTranscription', () => {
    it('should return existing transcription', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mockResult = createMockTranscriptionResult();
      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id,
          analysis: {
            transcript: mockResult
          }
        }
      });

      const result = await transcriptionService.getTranscription(mediaFile.id);

      expect(result).toMatchObject(mockResult);
    });

    it('should return null for media without transcription', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      const result = await transcriptionService.getTranscription(mediaFile.id);

      expect(result).toBeNull();
    });

    it('should return null for non-existent media', async () => {
      const fakeId = '123e4567-e89b-12d3-a456-426614174000';
      const result = await transcriptionService.getTranscription(fakeId);

      expect(result).toBeNull();
    });
  });

  describe('exportTranscript', () => {
    let mediaId: string;

    beforeEach(async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      // Create transcription using mock provider
      await transcriptionService.transcribe(mediaFile.id, {
        provider: 'mock',
        outputFormats: ['json', 'vtt', 'srt', 'text']
      });

      mediaId = mediaFile.id;
    });

    it('should export transcript in VTT format', async () => {
      const vttContent = await transcriptionService.exportTranscript(mediaId, 'vtt');

      expect(vttContent).toMatch(/^WEBVTT/);
      expect(vttContent).toMatch(/\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}/);
      expect(vttContent).toContain('mock transcription segment');
    });

    it('should export transcript in SRT format', async () => {
      const srtContent = await transcriptionService.exportTranscript(mediaId, 'srt');

      expect(srtContent).toMatch(/^\d+$/m);
      expect(srtContent).toMatch(/\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}/);
      expect(srtContent).toContain('mock transcription segment');
    });

    it('should export transcript in text format', async () => {
      const textContent = await transcriptionService.exportTranscript(mediaId, 'text');

      expect(textContent).not.toMatch(/\d{2}:\d{2}:\d{2}/); // No timestamps
      expect(textContent).toContain('mock transcription segment');
      expect(typeof textContent).toBe('string');
      expect(textContent.length).toBeGreaterThan(0);
    });

    it('should export transcript in JSON format', async () => {
      const jsonContent = await transcriptionService.exportTranscript(mediaId, 'json');

      const parsed = JSON.parse(jsonContent);
      expect(parsed).toMatchObject({
        text: expect.any(String),
        segments: expect.any(Array),
        language: 'en',
        duration: expect.any(Number)
      });
    });

    it('should throw error for media without transcription', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      await expect(
        transcriptionService.exportTranscript(mediaFile.id, 'vtt')
      ).rejects.toThrow('No transcription found for media file');
    });
  });

  describe('searchTranscripts', () => {
    beforeEach(async () => {
      const project1 = await testContext.prisma.project.create({
        data: createMockProject({ name: 'Project 1' })
      });

      const project2 = await testContext.prisma.project.create({
        data: createMockProject({ name: 'Project 2' })
      });

      // Create media files with transcriptions
      const media1 = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project1.id,
          analysis: {
            transcript: createMockTranscriptionResult({
              text: 'This is about artificial intelligence and machine learning',
              segments: [
                {
                  id: randomUUID(),
                  start: 0,
                  end: 10,
                  text: 'This is about artificial intelligence and machine learning',
                  confidence: 0.95
                }
              ]
            })
          }
        }
      });

      const media2 = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project2.id,
          analysis: {
            transcript: createMockTranscriptionResult({
              text: 'We are discussing video editing techniques today',
              segments: [
                {
                  id: randomUUID(),
                  start: 0,
                  end: 10,
                  text: 'We are discussing video editing techniques today',
                  confidence: 0.92
                }
              ]
            })
          }
        }
      });

      const media3 = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project1.id,
          analysis: {
            transcript: createMockTranscriptionResult({
              text: 'Machine learning algorithms are very powerful',
              segments: [
                {
                  id: randomUUID(),
                  start: 0,
                  end: 10,
                  text: 'Machine learning algorithms are very powerful',
                  confidence: 0.89
                }
              ]
            })
          }
        }
      });
    });

    it('should search transcripts by keyword', async () => {
      const results = await transcriptionService.searchTranscripts('machine learning');

      expect(results).toHaveLength(2);
      expect(results[0]).toMatchObject({
        mediaId: expect.any(String),
        mediaPath: expect.any(String),
        projectName: expect.any(String),
        segments: expect.arrayContaining([
          expect.objectContaining({
            text: expect.stringMatching(/machine learning/i)
          })
        ])
      });
    });

    it('should search transcripts within specific project', async () => {
      const projects = await testContext.prisma.project.findMany();
      const project1 = projects.find(p => p.name === 'Project 1');

      const results = await transcriptionService.searchTranscripts('machine learning', {
        projectId: project1?.id
      });

      expect(results).toHaveLength(2);
      results.forEach(result => {
        expect(result.projectName).toBe('Project 1');
      });
    });

    it('should search transcripts for specific media IDs', async () => {
      const mediaFiles = await testContext.prisma.mediaFile.findMany();
      const specificMediaId = mediaFiles[0].id;

      const results = await transcriptionService.searchTranscripts('artificial', {
        mediaIds: [specificMediaId]
      });

      expect(results).toHaveLength(1);
      expect(results[0].mediaId).toBe(specificMediaId);
    });

    it('should return empty array for non-matching query', async () => {
      const results = await transcriptionService.searchTranscripts('nonexistent keyword');

      expect(results).toHaveLength(0);
    });

    it('should handle case-insensitive search', async () => {
      const results = await transcriptionService.searchTranscripts('MACHINE LEARNING');

      expect(results.length).toBeGreaterThan(0);
      results.forEach(result => {
        expect(result.segments.some(s => 
          s.text.toLowerCase().includes('machine learning')
        )).toBe(true);
      });
    });
  });

  describe('Format Generation', () => {
    it('should format VTT timestamps correctly', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      await transcriptionService.transcribe(mediaFile.id, {
        provider: 'mock',
        outputFormats: ['vtt']
      });

      const vttContent = await transcriptionService.exportTranscript(mediaFile.id, 'vtt');
      
      // Check VTT format: HH:MM:SS.mmm --> HH:MM:SS.mmm
      expect(vttContent).toMatch(/\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}/);
      expect(vttContent).toMatch(/^WEBVTT/);
    });

    it('should format SRT timestamps correctly', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id
        }
      });

      await transcriptionService.transcribe(mediaFile.id, {
        provider: 'mock',
        outputFormats: ['srt']
      });

      const srtContent = await transcriptionService.exportTranscript(mediaFile.id, 'srt');
      
      // Check SRT format: HH:MM:SS,mmm --> HH:MM:SS,mmm
      expect(srtContent).toMatch(/\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}/);
      expect(srtContent).toMatch(/^\d+$/m);
    });

    it('should handle fractional seconds in timestamps', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const customSegments = [
        {
          id: randomUUID(),
          start: 1.5,
          end: 3.75,
          text: 'Testing fractional timestamps',
          confidence: 0.95
        }
      ];

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id,
          analysis: {
            transcript: createMockTranscriptionResult({
              segments: customSegments,
              text: customSegments.map(s => s.text).join(' '),
              duration: 3.75
            })
          }
        }
      });

      const vttContent = await transcriptionService.exportTranscript(mediaFile.id, 'vtt');
      const srtContent = await transcriptionService.exportTranscript(mediaFile.id, 'srt');

      // VTT should use dots for milliseconds
      expect(vttContent).toMatch(/00:00:01\.500 --> 00:00:03\.750/);
      
      // SRT should use commas for milliseconds
      expect(srtContent).toMatch(/00:00:01,500 --> 00:00:03,750/);
    });
  });

  describe('Error Handling', () => {
    it('should throw error for non-existent media file', async () => {
      const fakeId = '123e4567-e89b-12d3-a456-426614174000';

      await expect(
        transcriptionService.transcribe(fakeId, { provider: 'mock' })
      ).rejects.toThrow('Media file not found');
    });

    it('should handle invalid UUID gracefully', async () => {
      const invalidId = 'not-a-uuid';

      await expect(
        transcriptionService.transcribe(invalidId, { provider: 'mock' })
      ).rejects.toThrow();
    });

    it('should handle missing transcription analysis', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id,
          analysis: null
        }
      });

      const result = await transcriptionService.getTranscription(mediaFile.id);
      expect(result).toBeNull();
    });

    it('should handle corrupted transcription data', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile(),
          projectId: project.id,
          analysis: {
            transcript: {
              // Missing required fields
              text: 'Some text'
            }
          }
        }
      });

      const result = await transcriptionService.getTranscription(mediaFile.id);
      
      // Should handle missing fields gracefully
      expect(result?.text).toBe('Some text');
      expect(result?.segments).toBeUndefined();
    });
  });

  describe('Performance and Edge Cases', () => {
    it('should handle empty media file metadata', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile({
            metadata: {} // No duration
          }),
          projectId: project.id
        }
      });

      const result = await transcriptionService.transcribe(mediaFile.id, {
        provider: 'mock'
      });

      expect(result).toBeDefined();
      expect(result.segments.length).toBeGreaterThan(0);
    });

    it('should handle very short duration', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile({
            metadata: { duration: 0.5 } // Half second
          }),
          projectId: project.id
        }
      });

      const result = await transcriptionService.transcribe(mediaFile.id, {
        provider: 'mock',
        blockDuration: 10
      });

      expect(result.duration).toBe(0.5);
      expect(result.segments.length).toBe(1); // Should create at least one segment
    });

    it('should handle very long duration efficiently', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const mediaFile = await testContext.prisma.mediaFile.create({
        data: {
          ...createMockMediaFile({
            metadata: { duration: 3600 } // 1 hour
          }),
          projectId: project.id
        }
      });

      const result = await transcriptionService.transcribe(mediaFile.id, {
        provider: 'mock',
        blockDuration: 60 // 1-minute blocks
      });

      expect(result.duration).toBe(3600);
      expect(result.segments.length).toBe(360); // 60 segments of 10 seconds each
      expect(result.text.length).toBeGreaterThan(0);
    });
  });
});