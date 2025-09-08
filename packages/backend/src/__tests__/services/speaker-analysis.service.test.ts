import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { SpeakerAnalysisService } from '../../services/speaker-analysis.service.js';
import { createMockPrisma, createMockEvents, createMockMediaFile } from '../helpers.js';
import { randomUUID } from 'crypto';

describe('SpeakerAnalysisService', () => {
  let service: SpeakerAnalysisService;
  let mockPrisma: any;
  let mockEvents: any;

  beforeEach(() => {
    mockPrisma = createMockPrisma();
    mockEvents = createMockEvents();
    
    service = new SpeakerAnalysisService({
      prisma: mockPrisma,
      events: mockEvents
    });
  });

  afterEach(async () => {
    await service.cleanup();
  });

  describe('analyzeSpeakers', () => {
    it('should analyze speakers with mock provider', async () => {
      const mediaFile = createMockMediaFile({
        metadata: { duration: 120 }
      });
      
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);

      const result = await service.analyzeSpeakers(mediaFile.id, {
        provider: 'mock',
        maxSpeakers: 2
      });

      expect(result).toBeDefined();
      expect(result.speakers).toHaveLength(2);
      expect(result.segments.length).toBeGreaterThan(0);
      expect(result.totalDuration).toBe(120);
      expect(result.dominantSpeaker).toBeDefined();
      expect(result.speakerChangeFrequency).toBeGreaterThan(0);
      expect(result.timeline).toHaveLength(result.segments.length);

      // Verify speakers have valid data
      result.speakers.forEach(speaker => {
        expect(speaker.id).toBeDefined();
        expect(speaker.label).toBeDefined();
        expect(speaker.totalDuration).toBeGreaterThan(0);
        expect(speaker.segmentCount).toBeGreaterThan(0);
        expect(speaker.averageConfidence).toBeGreaterThan(0);
        expect(speaker.characteristics).toBeDefined();
      });

      // Verify segments have valid timing
      result.segments.forEach(segment => {
        expect(segment.start).toBeDefined();
        expect(segment.end).toBeGreaterThan(segment.start);
        expect(segment.duration).toBe(segment.end - segment.start);
        expect(segment.confidence).toBeGreaterThan(0);
        expect(segment.speakerId).toBeDefined();
      });
    });

    it('should throw error for non-existent media file', async () => {
      mockPrisma.mediaFile.findUnique.mockResolvedValue(null);

      await expect(service.analyzeSpeakers('non-existent-id')).rejects.toThrow('Media file not found');
    });

    it('should handle different speaker analysis options', async () => {
      const mediaFile = createMockMediaFile({
        metadata: { duration: 300 }
      });
      
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);

      const result = await service.analyzeSpeakers(mediaFile.id, {
        provider: 'mock',
        maxSpeakers: 5,
        minSpeakerDuration: 5.0,
        confidenceThreshold: 0.8
      });

      expect(result.speakers.length).toBeLessThanOrEqual(5);
      
      // Check that segments meet minimum duration
      result.segments.forEach(segment => {
        expect(segment.duration).toBeGreaterThanOrEqual(5.0);
        expect(segment.confidence).toBeGreaterThanOrEqual(0.8);
      });
    });

    it('should throw error for unsupported provider', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);

      await expect(service.analyzeSpeakers(mediaFile.id, {
        provider: 'pyannote' as any
      })).rejects.toThrow('integration not yet implemented');
    });
  });

  describe('getSpeakerAnalysis', () => {
    it('should return existing speaker analysis', async () => {
      const mockAnalysis = {
        speakers: [
          { id: randomUUID(), label: 'Speaker 1', totalDuration: 60 }
        ],
        segments: [],
        totalDuration: 120
      };

      mockPrisma.mediaFile.findUnique.mockResolvedValue({
        id: 'media-1',
        analysis: { speakers: mockAnalysis }
      });

      const result = await service.getSpeakerAnalysis('media-1');
      expect(result).toEqual(mockAnalysis);
    });

    it('should return null for media without speaker analysis', async () => {
      mockPrisma.mediaFile.findUnique.mockResolvedValue({
        id: 'media-1',
        analysis: null
      });

      const result = await service.getSpeakerAnalysis('media-1');
      expect(result).toBeNull();
    });
  });

  describe('exportSpeakerTimeline', () => {
    beforeEach(() => {
      const mockAnalysis = {
        speakers: [
          { id: randomUUID(), label: 'Speaker 1' }
        ],
        timeline: [
          {
            timestamp: 0,
            speakerId: randomUUID(),
            speakerLabel: 'Speaker 1',
            duration: 10.5,
            text: 'Hello world'
          }
        ]
      };

      mockPrisma.mediaFile.findUnique.mockResolvedValue({
        id: 'media-1',
        analysis: { speakers: mockAnalysis }
      });
    });

    it('should export timeline as JSON', async () => {
      const result = await service.exportSpeakerTimeline('media-1', 'json');
      const parsed = JSON.parse(result);
      
      expect(parsed.timeline).toBeDefined();
      expect(parsed.timeline).toHaveLength(1);
      expect(parsed.timeline[0].speakerLabel).toBe('Speaker 1');
    });

    it('should export timeline as CSV', async () => {
      const result = await service.exportSpeakerTimeline('media-1', 'csv');
      
      expect(result).toContain('Timestamp,Speaker ID,Speaker Label');
      expect(result).toContain('0.000,speaker_1,"Speaker 1"');
      expect(result).toContain('"Hello world"');
    });

    it('should export timeline as VTT', async () => {
      const result = await service.exportSpeakerTimeline('media-1', 'vtt');
      
      expect(result).toContain('WEBVTT');
      expect(result).toContain('NOTE Speaker Timeline');
      expect(result).toContain('00:00:00.000 --> 00:00:10.500');
      expect(result).toContain('<v Speaker 1>Hello world</v>');
    });

    it('should throw error for non-existent analysis', async () => {
      mockPrisma.mediaFile.findUnique.mockResolvedValue({
        id: 'media-1',
        analysis: null
      });

      await expect(service.exportSpeakerTimeline('media-1', 'json')).rejects.toThrow('No speaker analysis found');
    });

    it('should throw error for unsupported format', async () => {
      await expect(service.exportSpeakerTimeline('media-1', 'xml' as any)).rejects.toThrow('Unsupported export format');
    });
  });

  describe('searchBySpeaker', () => {
    it('should search for speaker across media files', async () => {
      const mockResults = [
        {
          id: 'media-1',
          path: '/path/to/video1.mp4',
          analysis: {
            speakers: {
              speakers: [
                { id: 'john_doe', totalDuration: 45.2 }
              ],
              segments: [
                { speakerId: 'john_doe', duration: 15.0 }
              ]
            }
          },
          project: { name: 'Project 1' }
        }
      ];

      mockPrisma.mediaFile.findMany.mockResolvedValue(mockResults);

      const results = await service.searchBySpeaker('john_doe', {
        minDuration: 10
      });

      expect(results).toHaveLength(1);
      expect(results[0].mediaId).toBe('media-1');
      expect(results[0].projectName).toBe('Project 1');
      expect(results[0].segments).toHaveLength(1);
      expect(results[0].totalParticipation).toBe(45.2);
    });

    it('should filter by project ID', async () => {
      mockPrisma.mediaFile.findMany.mockResolvedValue([]);

      await service.searchBySpeaker('speaker-1', {
        projectId: 'project-1',
        minDuration: 5
      });

      expect(mockPrisma.mediaFile.findMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          projectId: 'project-1'
        }),
        select: expect.any(Object)
      });
    });
  });

  describe('linkWithTranscription', () => {
    it('should link speaker segments with transcription text', async () => {
      // Mock TranscriptionService
      const mockTranscriptionService = {
        getTranscription: jest.fn().mockResolvedValue({
          segments: [
            { start: 0, end: 5, text: 'Hello there' },
            { start: 5, end: 10, text: 'How are you?' }
          ]
        })
      };

      // Mock the import
      jest.doMock('../../services/transcription.service.js', () => ({
        TranscriptionService: jest.fn(() => mockTranscriptionService)
      }));

      const speakerResult = {
        speakers: [{ id: randomUUID(), label: 'Speaker 1' }],
        segments: [
          {
            id: randomUUID(),
            speakerId: randomUUID(),
            speakerLabel: 'Speaker 1',
            start: 0,
            end: 8,
            duration: 8,
            confidence: 0.9
          }
        ],
        timeline: [],
        totalDuration: 120,
        dominantSpeaker: randomUUID(),
        speakerChangeFrequency: 0.5
      };

      // Use reflection to access private method
      const linkMethod = (service as any).linkWithTranscription.bind(service);
      const result = await linkMethod('media-1', speakerResult);

      expect(result.segments[0].text).toBe('Hello there How are you?');
      expect(result.timeline[0].text).toBe('Hello there How are you?');
    });
  });
});