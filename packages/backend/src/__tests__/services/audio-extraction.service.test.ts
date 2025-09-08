import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { AudioExtractionService } from '../../services/audio-extraction.service.js';
import { createMockPrisma, createMockEvents, createMockMediaFile } from '../helpers.js';
import fs from 'fs/promises';
import path from 'path';

// Mock ffmpeg
jest.mock('fluent-ffmpeg', () => {
  const mockCommand = {
    audioCodec: jest.fn().mockReturnThis(),
    audioFrequency: jest.fn().mockReturnThis(),
    audioChannels: jest.fn().mockReturnThis(),
    audioBitrate: jest.fn().mockReturnThis(),
    output: jest.fn().mockReturnThis(),
    on: jest.fn().mockReturnThis(),
    run: jest.fn()
  };

  const mockFfmpeg = jest.fn(() => mockCommand);
  mockFfmpeg.ffprobe = jest.fn();
  
  return mockFfmpeg;
});

// Mock fs
jest.mock('fs/promises', () => ({
  mkdir: jest.fn(),
  stat: jest.fn(),
  access: jest.fn(),
  unlink: jest.fn()
}));

describe('AudioExtractionService', () => {
  let service: AudioExtractionService;
  let mockPrisma: any;
  let mockEvents: any;
  let mockFs: jest.Mocked<typeof fs>;
  let mockFfmpeg: any;

  beforeEach(() => {
    mockPrisma = createMockPrisma();
    mockEvents = createMockEvents();
    mockFs = fs as jest.Mocked<typeof fs>;
    mockFfmpeg = require('fluent-ffmpeg');
    
    service = new AudioExtractionService({
      prisma: mockPrisma,
      events: mockEvents
    });

    // Reset mocks
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await service.cleanup();
  });

  describe('extractAudio', () => {
    it('should extract audio with default options', async () => {
      const mediaFile = createMockMediaFile({
        path: '/path/to/video.mp4'
      });
      
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);
      
      // Mock successful extraction
      const mockCommand = mockFfmpeg();
      mockCommand.run.mockImplementation(() => {
        // Simulate successful extraction by calling 'end' callback
        const onEndCallback = mockCommand.on.mock.calls.find(call => call[0] === 'end')?.[1];
        setTimeout(() => onEndCallback?.(), 0);
      });

      // Mock file stats
      mockFs.stat.mockResolvedValue({ size: 1024000 } as any);
      
      // Mock ffprobe for duration
      mockFfmpeg.ffprobe.mockImplementation((path, callback) => {
        callback(null, { format: { duration: 120.5 } });
      });

      const result = await service.extractAudio(mediaFile.id);

      expect(result).toBeDefined();
      expect(result.format).toBe('wav');
      expect(result.sampleRate).toBe(16000);
      expect(result.channels).toBe(1);
      expect(result.duration).toBe(120.5);
      expect(result.size).toBe(1024000);
      expect(result.path).toContain('audio_');
      
      // Verify extraction was called with correct parameters
      expect(mockCommand.audioCodec).toHaveBeenCalledWith('pcm_s16le');
      expect(mockCommand.audioFrequency).toHaveBeenCalledWith(16000);
      expect(mockCommand.audioChannels).toHaveBeenCalledWith(1);
    });

    it('should extract audio with custom options', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);

      // Mock successful extraction
      const mockCommand = mockFfmpeg();
      mockCommand.run.mockImplementation(() => {
        const onEndCallback = mockCommand.on.mock.calls.find(call => call[0] === 'end')?.[1];
        setTimeout(() => onEndCallback?.(), 0);
      });

      mockFs.stat.mockResolvedValue({ size: 2048000 } as any);
      mockFfmpeg.ffprobe.mockImplementation((path, callback) => {
        callback(null, { format: { duration: 300 } });
      });

      const result = await service.extractAudio(mediaFile.id, {
        format: 'mp3',
        sampleRate: 44100,
        channels: 2
      });

      expect(result.format).toBe('mp3');
      expect(result.sampleRate).toBe(44100);
      expect(result.channels).toBe(2);
      
      // Verify MP3 extraction was called correctly
      expect(mockCommand.audioCodec).toHaveBeenCalledWith('libmp3lame');
      expect(mockCommand.audioFrequency).toHaveBeenCalledWith(44100);
      expect(mockCommand.audioChannels).toHaveBeenCalledWith(2);
      expect(mockCommand.audioBitrate).toHaveBeenCalledWith('128k');
    });

    it('should return cached audio if available', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);

      // First extraction - setup mocks
      const mockCommand = mockFfmpeg();
      mockCommand.run.mockImplementation(() => {
        const onEndCallback = mockCommand.on.mock.calls.find(call => call[0] === 'end')?.[1];
        setTimeout(() => onEndCallback?.(), 0);
      });

      mockFs.stat.mockResolvedValue({ size: 1024000 } as any);
      mockFs.access.mockResolvedValue(undefined); // File exists
      mockFfmpeg.ffprobe.mockImplementation((path, callback) => {
        callback(null, { format: { duration: 120 } });
      });

      // First call - should extract
      const result1 = await service.extractAudio(mediaFile.id);
      
      // Reset call counts
      jest.clearAllMocks();
      mockFs.access.mockResolvedValue(undefined); // File still exists

      // Second call - should return cached
      const result2 = await service.extractAudio(mediaFile.id);

      expect(result2).toEqual(result1);
      // Should not call ffmpeg again
      expect(mockFfmpeg).not.toHaveBeenCalled();
    });

    it('should handle extraction errors', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);

      // Mock failed extraction
      const mockCommand = mockFfmpeg();
      mockCommand.run.mockImplementation(() => {
        const onErrorCallback = mockCommand.on.mock.calls.find(call => call[0] === 'error')?.[1];
        setTimeout(() => onErrorCallback?.(new Error('FFmpeg extraction failed')), 0);
      });

      await expect(service.extractAudio(mediaFile.id)).rejects.toThrow('Audio extraction failed');
    });

    it('should throw error for non-existent media file', async () => {
      mockPrisma.mediaFile.findUnique.mockResolvedValue(null);

      await expect(service.extractAudio('non-existent-id')).rejects.toThrow('Media file not found');
    });
  });

  describe('preWarmAudio', () => {
    it('should pre-warm audio in multiple formats', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);

      // Mock successful extraction for multiple calls
      const mockCommand = mockFfmpeg();
      mockCommand.run.mockImplementation(() => {
        const onEndCallback = mockCommand.on.mock.calls.find(call => call[0] === 'end')?.[1];
        setTimeout(() => onEndCallback?.(), 0);
      });

      mockFs.stat.mockResolvedValue({ size: 1024000 } as any);
      mockFfmpeg.ffprobe.mockImplementation((path, callback) => {
        callback(null, { format: { duration: 120 } });
      });

      const formats = [
        { format: 'wav' as const, sampleRate: 16000, channels: 1 },
        { format: 'wav' as const, sampleRate: 44100, channels: 1 },
        { format: 'mp3' as const, sampleRate: 22050, channels: 1 }
      ];

      const results = await service.preWarmAudio(mediaFile.id, formats);

      expect(results).toHaveLength(3);
      results.forEach((result, index) => {
        expect(result.format).toBe(formats[index].format);
        expect(result.sampleRate).toBe(formats[index].sampleRate);
        expect(result.channels).toBe(formats[index].channels);
      });
    });

    it('should continue with other formats if one fails', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);

      let callCount = 0;
      const mockCommand = mockFfmpeg();
      mockCommand.run.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          // First call fails
          const onErrorCallback = mockCommand.on.mock.calls.find(call => call[0] === 'error')?.[1];
          setTimeout(() => onErrorCallback?.(new Error('First format failed')), 0);
        } else {
          // Second call succeeds
          const onEndCallback = mockCommand.on.mock.calls.find(call => call[0] === 'end')?.[1];
          setTimeout(() => onEndCallback?.(), 0);
        }
      });

      mockFs.stat.mockResolvedValue({ size: 1024000 } as any);
      mockFfmpeg.ffprobe.mockImplementation((path, callback) => {
        callback(null, { format: { duration: 120 } });
      });

      const formats = [
        { format: 'wav' as const, sampleRate: 16000, channels: 1 },
        { format: 'mp3' as const, sampleRate: 22050, channels: 1 }
      ];

      const results = await service.preWarmAudio(mediaFile.id, formats);

      // Should have 1 successful extraction (second format)
      expect(results).toHaveLength(1);
      expect(results[0].format).toBe('mp3');
    });
  });

  describe('getExtractedAudio', () => {
    it('should return cached audio if available', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);

      // First extract audio to populate cache
      const mockCommand = mockFfmpeg();
      mockCommand.run.mockImplementation(() => {
        const onEndCallback = mockCommand.on.mock.calls.find(call => call[0] === 'end')?.[1];
        setTimeout(() => onEndCallback?.(), 0);
      });

      mockFs.stat.mockResolvedValue({ size: 1024000 } as any);
      mockFs.access.mockResolvedValue(undefined);
      mockFfmpeg.ffprobe.mockImplementation((path, callback) => {
        callback(null, { format: { duration: 120 } });
      });

      await service.extractAudio(mediaFile.id);

      // Now get cached audio
      const result = await service.getExtractedAudio(mediaFile.id);
      
      expect(result).toBeDefined();
      expect(result?.format).toBe('wav');
    });

    it('should return null if no cached audio available', async () => {
      const result = await service.getExtractedAudio('non-cached-media');
      expect(result).toBeNull();
    });
  });

  describe('cleanupExtractedAudio', () => {
    it('should cleanup specific format', async () => {
      const mediaFile = createMockMediaFile();
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);

      // First extract to populate cache
      const mockCommand = mockFfmpeg();
      mockCommand.run.mockImplementation(() => {
        const onEndCallback = mockCommand.on.mock.calls.find(call => call[0] === 'end')?.[1];
        setTimeout(() => onEndCallback?.(), 0);
      });

      mockFs.stat.mockResolvedValue({ size: 1024000 } as any);
      mockFfmpeg.ffprobe.mockImplementation((path, callback) => {
        callback(null, { format: { duration: 120 } });
      });

      await service.extractAudio(mediaFile.id);

      // Cleanup specific format
      await service.cleanupExtractedAudio(mediaFile.id, {
        format: 'wav',
        sampleRate: 16000,
        channels: 1
      });

      expect(mockFs.unlink).toHaveBeenCalled();
      
      // Should return null after cleanup
      const result = await service.getExtractedAudio(mediaFile.id);
      expect(result).toBeNull();
    });
  });

  describe('getAudioCacheStats', () => {
    it('should return cache statistics', async () => {
      const stats = await service.getAudioCacheStats();
      
      expect(stats).toBeDefined();
      expect(stats.totalCached).toBe(0); // Initially empty
      expect(stats.totalSizeBytes).toBe(0);
      expect(stats.formatBreakdown).toEqual({});
    });
  });
});