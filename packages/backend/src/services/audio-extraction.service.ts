import { BaseService } from './base.service.js';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

export interface AudioExtractionOptions {
  format?: 'wav' | 'mp3';
  sampleRate?: number;
  channels?: number;
  bitDepth?: number;
}

export interface ExtractedAudio {
  path: string;
  format: string;
  sampleRate: number;
  channels: number;
  duration: number;
  size: number;
}

export class AudioExtractionService extends BaseService {
  private readonly tempDir = process.env.TEMP_DIR || './temp';
  private readonly audioCache = new Map<string, ExtractedAudio>();
  
  constructor(context: any) {
    super(context);
    this.ensureTempDir();
  }
  
  private async ensureTempDir(): Promise<void> {
    try {
      await fs.mkdir(this.tempDir, { recursive: true });
    } catch (error) {
      console.error('Failed to create temp directory:', error);
    }
  }

  private getCacheKey(mediaId: string, options: AudioExtractionOptions): string {
    const optionsStr = JSON.stringify(options);
    return crypto.createHash('md5').update(`${mediaId}-${optionsStr}`).digest('hex');
  }

  private getAudioPath(cacheKey: string, format: string): string {
    return path.join(this.tempDir, `audio_${cacheKey}.${format}`);
  }

  async extractAudio(mediaId: string, options: AudioExtractionOptions = {}): Promise<ExtractedAudio> {
    const {
      format = 'wav',
      sampleRate = 16000,
      channels = 1,
      bitDepth = 16
    } = options;

    const cacheKey = this.getCacheKey(mediaId, options);
    
    // Check if already cached
    if (this.audioCache.has(cacheKey)) {
      const cached = this.audioCache.get(cacheKey)!;
      
      // Verify file still exists
      try {
        await fs.access(cached.path);
        return cached;
      } catch (error) {
        // File no longer exists, remove from cache
        this.audioCache.delete(cacheKey);
      }
    }

    // Get media file info
    const mediaFile = await this.prisma.mediaFile.findUnique({
      where: { id: mediaId }
    });

    if (!mediaFile) {
      throw this.createError('Media file not found', 'MEDIA_NOT_FOUND', 404);
    }

    const outputPath = this.getAudioPath(cacheKey, format);
    
    try {
      const extractedAudio = await this.performExtraction(
        mediaFile.path, 
        outputPath, 
        { format, sampleRate, channels, bitDepth }
      );

      // Cache the result
      this.audioCache.set(cacheKey, extractedAudio);

      // Store extraction info in database for tracking
      await this.updateMediaWithAudioExtraction(mediaId, extractedAudio, options);

      return extractedAudio;

    } catch (error) {
      this.emitError('audio-extraction', error as Error, { mediaId });
      throw this.createError(`Audio extraction failed: ${(error as Error).message}`, 'AUDIO_EXTRACTION_FAILED');
    }
  }

  private async performExtraction(
    inputPath: string, 
    outputPath: string, 
    options: Required<Pick<AudioExtractionOptions, 'format' | 'sampleRate' | 'channels' | 'bitDepth'>>
  ): Promise<ExtractedAudio> {
    return new Promise((resolve, reject) => {
      const command = ffmpeg(inputPath);

      // Configure audio settings based on format
      if (options.format === 'wav') {
        command
          .audioCodec('pcm_s16le')
          .audioFrequency(options.sampleRate)
          .audioChannels(options.channels);
      } else if (options.format === 'mp3') {
        command
          .audioCodec('libmp3lame')
          .audioFrequency(options.sampleRate)
          .audioChannels(options.channels)
          .audioBitrate('128k');
      }

      command
        .output(outputPath)
        .on('start', (commandLine) => {
          console.log(`Starting audio extraction: ${commandLine}`);
        })
        .on('progress', (progress) => {
          if (progress.percent) {
            this.events.emit('audio-extraction:progress', { 
              progress: Math.round(progress.percent) 
            });
          }
        })
        .on('end', async () => {
          try {
            const stats = await fs.stat(outputPath);
            
            // Get duration from ffprobe
            const duration = await this.getAudioDuration(outputPath);
            
            resolve({
              path: outputPath,
              format: options.format,
              sampleRate: options.sampleRate,
              channels: options.channels,
              duration,
              size: stats.size
            });
          } catch (error) {
            reject(error);
          }
        })
        .on('error', reject)
        .run();
    });
  }

  private async getAudioDuration(audioPath: string): Promise<number> {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(audioPath, (err, metadata) => {
        if (err) {
          reject(err);
        } else {
          resolve(metadata.format.duration || 0);
        }
      });
    });
  }

  async getExtractedAudio(mediaId: string, options: AudioExtractionOptions = {}): Promise<ExtractedAudio | null> {
    const cacheKey = this.getCacheKey(mediaId, options);
    
    if (this.audioCache.has(cacheKey)) {
      const cached = this.audioCache.get(cacheKey)!;
      
      // Verify file still exists
      try {
        await fs.access(cached.path);
        return cached;
      } catch (error) {
        // File no longer exists, remove from cache
        this.audioCache.delete(cacheKey);
      }
    }

    return null;
  }

  async preWarmAudio(mediaId: string, formats: AudioExtractionOptions[] = []): Promise<ExtractedAudio[]> {
    const defaultFormats: AudioExtractionOptions[] = [
      // Standard transcription format (Whisper)
      { format: 'wav', sampleRate: 16000, channels: 1 },
      // High quality for speaker analysis
      { format: 'wav', sampleRate: 44100, channels: 1 },
      // Compressed format for quick processing
      { format: 'mp3', sampleRate: 22050, channels: 1 }
    ];

    const formatsToExtract = formats.length > 0 ? formats : defaultFormats;
    const results: ExtractedAudio[] = [];

    for (const format of formatsToExtract) {
      try {
        const extracted = await this.extractAudio(mediaId, format);
        results.push(extracted);
      } catch (error) {
        console.error(`Failed to pre-warm audio format ${JSON.stringify(format)}:`, error);
        // Continue with other formats even if one fails
      }
    }

    return results;
  }

  private async updateMediaWithAudioExtraction(
    mediaId: string, 
    extractedAudio: ExtractedAudio, 
    options: AudioExtractionOptions
  ): Promise<void> {
    const existingMedia = await this.prisma.mediaFile.findUnique({
      where: { id: mediaId }
    });
    
    const audioExtractions = existingMedia?.analysis?.audioExtractions || {};
    const cacheKey = this.getCacheKey(mediaId, options);
    
    audioExtractions[cacheKey] = {
      ...extractedAudio,
      options,
      extractedAt: new Date().toISOString()
    };

    const updatedAnalysis = {
      ...(existingMedia?.analysis || {}),
      audioExtractions
    };
    
    await this.prisma.mediaFile.update({
      where: { id: mediaId },
      data: {
        analysis: updatedAnalysis
      }
    });
  }

  async cleanupExtractedAudio(mediaId: string, options?: AudioExtractionOptions): Promise<void> {
    if (options) {
      // Clean up specific format
      const cacheKey = this.getCacheKey(mediaId, options);
      const cached = this.audioCache.get(cacheKey);
      
      if (cached) {
        await this.cleanupFile(cached.path);
        this.audioCache.delete(cacheKey);
      }
    } else {
      // Clean up all cached audio for this media
      const keysToRemove: string[] = [];
      
      for (const [cacheKey, extracted] of this.audioCache.entries()) {
        if (cacheKey.startsWith(mediaId)) {
          await this.cleanupFile(extracted.path);
          keysToRemove.push(cacheKey);
        }
      }
      
      keysToRemove.forEach(key => this.audioCache.delete(key));
    }
  }

  private async cleanupFile(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      // Ignore cleanup errors
    }
  }

  async getAudioCacheStats(): Promise<any> {
    const stats = {
      totalCached: this.audioCache.size,
      totalSizeBytes: 0,
      formatBreakdown: {} as Record<string, number>,
      oldestExtraction: null as Date | null,
      newestExtraction: null as Date | null
    };

    for (const extracted of this.audioCache.values()) {
      stats.totalSizeBytes += extracted.size;
      stats.formatBreakdown[extracted.format] = (stats.formatBreakdown[extracted.format] || 0) + 1;
    }

    return stats;
  }

  async cleanup(): Promise<void> {
    // Clean up all cached files
    for (const extracted of this.audioCache.values()) {
      await this.cleanupFile(extracted.path);
    }
    
    this.audioCache.clear();
    await super.cleanup();
  }
}