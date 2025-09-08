import { BaseService } from './base.service.js';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs/promises';
import path from 'path';
import { OpenAI } from 'openai';
// @ts-ignore - whisper-node doesn't have types
import whisper from 'whisper-node';

export interface TranscriptionSegment {
  id: number;
  start: number;
  end: number;
  text: string;
  confidence?: number;
  speaker?: string;
}

export interface TranscriptionResult {
  text: string;
  segments: TranscriptionSegment[];
  language: string;
  duration: number;
}

export interface TranscriptionOptions {
  language?: string;
  model?: 'tiny' | 'base' | 'small' | 'medium' | 'large';
  diarization?: boolean;
  maxSpeakers?: number;
  blockDuration?: number; // Duration of each block in seconds for precise timing
  provider?: 'local' | 'openai' | 'mock';
  outputFormats?: ('text' | 'vtt' | 'srt' | 'json')[];
}

export interface SubtitleBlock {
  index: number;
  startTime: string;
  endTime: string;
  text: string;
}

export class TranscriptionService extends BaseService {
  private openai?: OpenAI;
  private readonly tempDir = process.env.TEMP_DIR || './temp';
  private readonly maxFileSize = 25 * 1024 * 1024; // 25MB limit for OpenAI API
  
  constructor(context: any) {
    super(context);
    
    // Initialize OpenAI if API key is provided
    if (process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
      });
    }
    
    // Ensure temp directory exists
    this.ensureTempDir();
  }
  
  private async ensureTempDir(): Promise<void> {
    try {
      await fs.mkdir(this.tempDir, { recursive: true });
    } catch (error) {
      console.error('Failed to create temp directory:', error);
    }
  }
  
  /**
   * Main transcription method - handles both full file and block-based processing
   */
  async transcribe(mediaId: string, options: TranscriptionOptions = {}): Promise<TranscriptionResult> {
    const {
      model = 'base',
      language,
      diarization = false,
      maxSpeakers = 2,
      blockDuration = 30, // 30 second blocks for precise timing
      provider = 'local',
      outputFormats = ['json']
    } = options;
    
    // Get media file info
    const mediaFile = await this.prisma.mediaFile.findUnique({
      where: { id: mediaId }
    });
    
    if (!mediaFile) {
      throw this.createError('Media file not found', 'MEDIA_NOT_FOUND', 404);
    }
    
    try {
      let result: TranscriptionResult;
      
      // Choose transcription method based on provider
      if (provider === 'mock') {
        // Mock transcription for testing - no audio extraction needed
        result = await this.createMockTranscription(mediaFile, blockDuration);
        
        // Generate output formats for mock data
        const outputs = await this.generateOutputFormats(result, outputFormats, mediaId);
        
        // Update database with transcription results
        await this.updateMediaAnalysis(mediaId, result, outputs);
        
        return result;
      } else {
        // Extract audio for transcription (only for real providers)
        const audioPath = await this.extractAudio(mediaFile.path, mediaId);
        
        if (provider === 'openai' && this.openai) {
          const fileSize = (await fs.stat(audioPath)).size;
          if (fileSize > this.maxFileSize) {
            // Large file - use block-based processing
            result = await this.transcribeBlocks(audioPath, mediaFile, { ...options, model, language, blockDuration });
          } else {
            // Small file - use direct OpenAI API
            result = await this.transcribeWithOpenAI(audioPath, { model, language });
          }
        } else {
          // Use local Whisper with block processing for better timing
          result = await this.transcribeWithWhisper(audioPath, mediaFile, { 
            model, language, diarization, maxSpeakers, blockDuration 
          });
        }
        
        // Generate output formats
        const outputs = await this.generateOutputFormats(result, outputFormats, mediaId);
        
        // Update database with transcription results
        await this.updateMediaAnalysis(mediaId, result, outputs);
        
        // Cleanup temporary files
        await this.cleanupFile(audioPath);
      }
      
      return result;
      
    } catch (error) {
      this.emitError('transcription', error as Error, { mediaId });
      throw this.createError(`Transcription failed: ${(error as Error).message}`, 'TRANSCRIPTION_FAILED');
    }
  }
  
  /**
   * Extract audio from media file for transcription
   */
  private async extractAudio(mediaPath: string, mediaId: string): Promise<string> {
    // Use the shared audio extraction service
    const { AudioExtractionService } = await import('./audio-extraction.service.js');
    const audioService = new AudioExtractionService({
      prisma: this.prisma,
      events: this.events
    });
    
    const extractedAudio = await audioService.extractAudio(mediaId, {
      format: 'wav',
      sampleRate: 16000,
      channels: 1
    });
    
    return extractedAudio.path;
  }
  
  /**
   * Transcribe using OpenAI Whisper API
   */
  private async transcribeWithOpenAI(audioPath: string, options: { model?: string; language?: string }): Promise<TranscriptionResult> {
    if (!this.openai) {
      throw new Error('OpenAI API key not configured');
    }
    
    const audioFile = await fs.readFile(audioPath);
    const audioBlob = new Blob([audioFile], { type: 'audio/wav' });
    const file = new File([audioBlob], path.basename(audioPath), { type: 'audio/wav' });
    
    const transcription = await this.openai.audio.transcriptions.create({
      file: file,
      model: 'whisper-1',
      language: options.language,
      response_format: 'verbose_json',
      timestamp_granularities: ['segment']
    });
    
    const segments: TranscriptionSegment[] = transcription.segments?.map((seg, index) => ({
      id: index,
      start: seg.start,
      end: seg.end,
      text: seg.text.trim(),
      confidence: (seg as any).avg_logprob ? Math.exp((seg as any).avg_logprob) : undefined
    })) || [];
    
    return {
      text: transcription.text,
      segments,
      language: transcription.language || 'unknown',
      duration: segments.length > 0 ? segments[segments.length - 1].end : 0
    };
  }
  
  /**
   * Transcribe using local Whisper with block-based processing
   */
  private async transcribeWithWhisper(
    audioPath: string, 
    mediaFile: any, 
    options: { model?: string; language?: string; diarization?: boolean; maxSpeakers?: number; blockDuration?: number }
  ): Promise<TranscriptionResult> {
    const { model = 'base', language, blockDuration = 30 } = options;
    
    // Get audio duration
    const duration = await this.getAudioDuration(audioPath);
    
    // Process in blocks for better timing accuracy
    const blockCount = Math.ceil(duration / blockDuration);
    const allSegments: TranscriptionSegment[] = [];
    let fullText = '';
    
    for (let i = 0; i < blockCount; i++) {
      const startTime = i * blockDuration;
      const endTime = Math.min((i + 1) * blockDuration, duration);
      
      // Extract block
      const blockPath = await this.extractAudioBlock(audioPath, startTime, endTime, `block_${i}`);
      
      try {
        // Transcribe block
        const blockResult = await whisper(blockPath, {
          modelName: model,
          language: language,
          outputDir: this.tempDir,
          outputFormat: 'json'
        });
        
        // Parse and adjust timing
        const blockSegments = this.parseWhisperOutput(blockResult, startTime);
        allSegments.push(...blockSegments);
        
        fullText += blockSegments.map(s => s.text).join(' ') + ' ';
        
        // Report progress
        const progress = Math.round(((i + 1) / blockCount) * 100);
        this.emitProgress(`transcription-${mediaFile.id}`, progress, `Processing block ${i + 1}/${blockCount}`);
        
      } finally {
        // Cleanup block file
        await this.cleanupFile(blockPath);
      }
    }
    
    return {
      text: fullText.trim(),
      segments: allSegments,
      language: language || 'unknown',
      duration
    };
  }
  
  /**
   * Block-based transcription for large files
   */
  private async transcribeBlocks(
    audioPath: string,
    mediaFile: any,
    options: TranscriptionOptions
  ): Promise<TranscriptionResult> {
    const { blockDuration = 30 } = options;
    const duration = await this.getAudioDuration(audioPath);
    const blockCount = Math.ceil(duration / blockDuration);
    const allSegments: TranscriptionSegment[] = [];
    let fullText = '';
    
    for (let i = 0; i < blockCount; i++) {
      const startTime = i * blockDuration;
      const endTime = Math.min((i + 1) * blockDuration, duration);
      
      const blockPath = await this.extractAudioBlock(audioPath, startTime, endTime, `block_${i}`);
      
      try {
        const blockResult = await this.transcribeWithOpenAI(blockPath, options);
        
        // Adjust timing relative to full file
        const adjustedSegments = blockResult.segments.map(seg => ({
          ...seg,
          start: seg.start + startTime,
          end: seg.end + startTime
        }));
        
        allSegments.push(...adjustedSegments);
        fullText += blockResult.text + ' ';
        
        const progress = Math.round(((i + 1) / blockCount) * 100);
        this.emitProgress(`transcription-${mediaFile.id}`, progress, `Processing block ${i + 1}/${blockCount}`);
        
      } finally {
        await this.cleanupFile(blockPath);
      }
    }
    
    return {
      text: fullText.trim(),
      segments: allSegments,
      language: 'unknown', // Will be detected from individual blocks
      duration
    };
  }
  
  /**
   * Extract a specific time block from audio
   */
  private async extractAudioBlock(audioPath: string, startTime: number, endTime: number, blockId: string): Promise<string> {
    const blockPath = path.join(this.tempDir, `${blockId}_${Date.now()}.wav`);
    
    return new Promise((resolve, reject) => {
      ffmpeg(audioPath)
        .seekInput(startTime)
        .duration(endTime - startTime)
        .audioCodec('pcm_s16le')
        .output(blockPath)
        .on('end', () => resolve(blockPath))
        .on('error', reject)
        .run();
    });
  }
  
  /**
   * Get audio duration using FFmpeg
   */
  private async getAudioDuration(audioPath: string): Promise<number> {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(audioPath, (err, metadata) => {
        if (err) return reject(err);
        resolve(metadata.format?.duration || 0);
      });
    });
  }
  
  /**
   * Parse Whisper output and adjust timing
   */
  private parseWhisperOutput(whisperOutput: any, timeOffset: number = 0): TranscriptionSegment[] {
    if (typeof whisperOutput === 'string') {
      // Simple text output - create single segment
      return [{
        id: 0,
        start: timeOffset,
        end: timeOffset + 30, // Assume 30 second block
        text: whisperOutput.trim()
      }];
    }
    
    // JSON output with segments
    if (whisperOutput.segments) {
      return whisperOutput.segments.map((seg: any, index: number) => ({
        id: index,
        start: seg.start + timeOffset,
        end: seg.end + timeOffset,
        text: seg.text.trim(),
        confidence: seg.confidence
      }));
    }
    
    return [];
  }
  
  /**
   * Generate various output formats (VTT, SRT, JSON)
   */
  private async generateOutputFormats(
    result: TranscriptionResult,
    formats: ('text' | 'vtt' | 'srt' | 'json')[],
    mediaId: string
  ): Promise<Record<string, string>> {
    const outputs: Record<string, string> = {};
    
    for (const format of formats) {
      const outputPath = path.join(this.tempDir, `${mediaId}_transcript.${format}`);
      
      switch (format) {
        case 'text':
          await fs.writeFile(outputPath, result.text);
          break;
        case 'vtt':
          const vttContent = this.generateVTT(result.segments);
          await fs.writeFile(outputPath, vttContent);
          break;
        case 'srt':
          const srtContent = this.generateSRT(result.segments);
          await fs.writeFile(outputPath, srtContent);
          break;
        case 'json':
          await fs.writeFile(outputPath, JSON.stringify(result, null, 2));
          break;
      }
      
      outputs[format] = outputPath;
    }
    
    return outputs;
  }
  
  /**
   * Generate WebVTT format
   */
  private generateVTT(segments: TranscriptionSegment[]): string {
    let vtt = 'WEBVTT\n\n';
    
    for (const segment of segments) {
      const startTime = this.formatTime(segment.start);
      const endTime = this.formatTime(segment.end);
      
      vtt += `${segment.id + 1}\n`;
      vtt += `${startTime} --> ${endTime}\n`;
      vtt += `${segment.text}\n\n`;
    }
    
    return vtt;
  }
  
  /**
   * Generate SRT format
   */
  private generateSRT(segments: TranscriptionSegment[]): string {
    let srt = '';
    
    for (const segment of segments) {
      const startTime = this.formatTime(segment.start, true);
      const endTime = this.formatTime(segment.end, true);
      
      srt += `${segment.id + 1}\n`;
      srt += `${startTime} --> ${endTime}\n`;
      srt += `${segment.text}\n\n`;
    }
    
    return srt;
  }
  
  /**
   * Format time for subtitles (VTT/SRT)
   */
  private formatTime(seconds: number, useSRTFormat = false): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    const separator = useSRTFormat ? ',' : '.';
    const wholeSeconds = Math.floor(secs);
    const milliseconds = Math.floor((secs - wholeSeconds) * 1000);
    
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${wholeSeconds.toString().padStart(2, '0')}${separator}${milliseconds.toString().padStart(3, '0')}`;
  }
  
  /**
   * Update media file analysis with transcription results
   */
  private async updateMediaAnalysis(
    mediaId: string, 
    result: TranscriptionResult, 
    outputs: Record<string, string>
  ): Promise<void> {
    const analysisData = {
      transcript: {
        text: result.text,
        segments: result.segments.map(seg => ({
          id: seg.id,
          start: seg.start,
          end: seg.end,
          text: seg.text,
          confidence: seg.confidence || 0
        })),
        language: result.language,
        duration: result.duration,
        generatedAt: new Date().toISOString(),
        outputs: Object.keys(outputs)
      }
    } as any;
    
    await this.prisma.mediaFile.update({
      where: { id: mediaId },
      data: {
        analysis: analysisData
      }
    });
  }
  
  /**
   * Get existing transcription for a media file
   */
  async getTranscription(mediaId: string): Promise<TranscriptionResult | null> {
    const mediaFile = await this.prisma.mediaFile.findUnique({
      where: { id: mediaId }
    });
    
    if (!mediaFile?.analysis || typeof mediaFile.analysis !== 'object' || !('transcript' in mediaFile.analysis)) {
      return null;
    }
    
    const transcript = (mediaFile.analysis as any).transcript;
    return {
      text: transcript.text,
      segments: transcript.segments,
      language: transcript.language,
      duration: transcript.duration
    };
  }
  
  /**
   * Search within transcriptions
   */
  async searchTranscripts(query: string, options: { projectId?: string; mediaIds?: string[] } = {}) {
    const { projectId, mediaIds } = options;
    
    const where: any = {
      analysis: {
        path: ['transcript', 'text'],
        string_contains: query
      }
    };
    
    if (projectId) where.projectId = projectId;
    if (mediaIds?.length) where.id = { in: mediaIds };
    
    const results = await this.prisma.mediaFile.findMany({
      where,
      select: {
        id: true,
        path: true,
        analysis: true,
        project: {
          select: { name: true }
        }
      }
    });
    
    return results.map((result: any) => ({
      mediaId: result.id,
      mediaPath: result.path,
      projectName: result.project?.name,
      segments: result.analysis?.transcript?.segments?.filter((seg: any) => 
        seg.text.toLowerCase().includes(query.toLowerCase())
      ) || []
    }));
  }
  
  /**
   * Export transcript in specified format
   */
  async exportTranscript(mediaId: string, format: 'text' | 'vtt' | 'srt' | 'json'): Promise<string> {
    const result = await this.getTranscription(mediaId);
    if (!result) {
      throw this.createError('No transcription found for media file', 'TRANSCRIPTION_NOT_FOUND', 404);
    }
    
    const outputs = await this.generateOutputFormats(result, [format], mediaId);
    return await fs.readFile(outputs[format], 'utf-8');
  }
  
  /**
   * Create mock transcription for testing purposes
   */
  private async createMockTranscription(mediaFile: any, blockDuration: number): Promise<TranscriptionResult> {
    const duration = mediaFile.metadata?.duration || 60;
    const segmentCount = Math.ceil(duration / 10); // 10-second segments
    const segments: TranscriptionSegment[] = [];
    
    for (let i = 0; i < segmentCount; i++) {
      const start = i * 10;
      const end = Math.min((i + 1) * 10, duration);
      
      segments.push({
        id: i,
        start,
        end,
        text: `This is mock transcription segment ${i + 1}. The speaker is discussing various topics in this ${Math.round(end - start)} second segment.`,
        confidence: 0.95
      });
    }
    
    const text = segments.map(s => s.text).join(' ');
    
    return {
      text,
      segments,
      language: 'en',
      duration
    };
  }
  
  /**
   * Cleanup temporary files
   */
  private async cleanupFile(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      // Ignore cleanup errors
    }
  }
  
  /**
   * Override parent cleanup method
   */
  async cleanup(): Promise<void> {
    // No general cleanup needed for transcription service
    await super.cleanup();
  }
}