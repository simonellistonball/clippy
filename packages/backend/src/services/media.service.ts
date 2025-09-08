import { BaseService, NotFoundError, ValidationError } from './base.service.js';
import type { ImportMediaInput } from '@clippy/shared';
import type { MultipartFile } from '@fastify/multipart';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';
import ffmpeg from 'fluent-ffmpeg';
import { promisify } from 'util';

interface UploadOptions {
  projectId?: string;
  analyze?: boolean;
  generateProxy?: boolean;
}

interface VideoMetadata {
  duration: number;
  width: number;
  height: number;
  fps: number;
  bitrate?: number;
  codec?: string;
  format?: string;
}

export class MediaService extends BaseService {
  private readonly uploadDir = process.env.UPLOAD_DIR || './uploads';
  private readonly proxyDir = process.env.PROXY_DIR || './proxies';
  
  private readonly supportedFormats = [
    'mp4', 'avi', 'mov', 'mkv', 'wmv', 'flv', 'webm',
    'mp3', 'wav', 'aac', 'ogg', 'flac',
    'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'
  ];

  async import(filePath: string, projectId?: string, options?: any): Promise<any> {
    try {
      // Verify file exists
      await fs.access(filePath);
      
      // Extract metadata
      const metadata = await this.extractMetadata(filePath);
      const hash = await this.calculateFileHash(filePath);
      
      // Check if file already exists
      const existingFile = await this.prisma.mediaFile.findUnique({
        where: { hash }
      });
      
      if (existingFile) {
        return existingFile;
      }
      
      // Determine media type
      const type = this.getMediaType(filePath);
      
      // Create database record
      const mediaFile = await this.prisma.mediaFile.create({
        data: {
          projectId,
          path: filePath,
          hash,
          type,
          metadata,
          analysis: options?.analyze ? await this.analyzeMedia(filePath) : null
        },
        include: {
          project: {
            select: { name: true }
          }
        }
      });
      
      // Clean up null project field to match schema expectations
      if (mediaFile.project === null) {
        delete mediaFile.project;
      }
      
      // Generate proxy if requested
      if (options?.generateProxy && type === 'VIDEO') {
        this.generateProxy(mediaFile.id, filePath).catch(err => {
          this.emitError('proxy-generation', err, { mediaId: mediaFile.id });
        });
      }
      
      this.events.emit('media:imported', { mediaId: mediaFile.id, projectId });
      
      return mediaFile;
    } catch (error) {
      throw this.createError(`Failed to import media: ${error.message}`, 'IMPORT_FAILED', 500);
    }
  }

  async uploadAndImport(file: MultipartFile, options: UploadOptions): Promise<any> {
    try {
      // Validate file
      if (!file.filename) {
        throw new ValidationError('No filename provided');
      }
      
      const fileExtension = path.extname(file.filename).toLowerCase().slice(1);
      if (!this.supportedFormats.includes(fileExtension)) {
        throw new ValidationError(`Unsupported file format: ${fileExtension}`);
      }
      
      // Ensure upload directory exists
      await fs.mkdir(this.uploadDir, { recursive: true });
      
      // Generate unique filename
      const uniqueId = crypto.randomBytes(16).toString('hex');
      const fileName = `${uniqueId}.${fileExtension}`;
      const filePath = path.join(this.uploadDir, fileName);
      
      // Save uploaded file
      const fsSync = await import('fs');
      await pipeline(file.file, fsSync.createWriteStream(filePath));
      
      // Import the saved file
      const result = await this.import(filePath, options.projectId, {
        analyze: options.analyze,
        generateProxy: options.generateProxy
      });
      
      this.events.emit('media:uploaded', { 
        mediaId: result.id, 
        filename: file.filename,
        projectId: options.projectId 
      });
      
      return result;
    } catch (error) {
      throw this.createError(`Failed to upload media: ${error.message}`, 'UPLOAD_FAILED', 500);
    }
  }

  async list(options: any = {}): Promise<any> {
    const {
      projectId,
      type,
      hasTranscript,
      page = 1,
      limit = 20
    } = options;
    
    const where: any = {};
    if (projectId) where.projectId = projectId;
    if (type) where.type = type;
    if (hasTranscript !== undefined) {
      where.analysis = hasTranscript 
        ? { not: null }
        : null;
    }
    
    const [items, total] = await Promise.all([
      this.prisma.mediaFile.findMany({
        where,
        ...this.buildPaginationQuery(page, limit),
        include: {
          project: {
            select: { name: true }
          }
        }
      }),
      this.prisma.mediaFile.count({ where })
    ]);
    
    // Clean up null project fields to match schema expectations
    const cleanedItems = items.map(item => {
      const cleaned = { ...item };
      if (cleaned.project === null) {
        delete cleaned.project;
      }
      return cleaned;
    });
    
    return this.formatPaginatedResponse(cleanedItems, total, page, limit);
  }

  async getById(id: string): Promise<any> {
    const mediaFile = await this.prisma.mediaFile.findUnique({
      where: { id },
      include: {
        project: {
          select: { name: true }
        }
      }
    });
    
    if (!mediaFile) {
      throw new NotFoundError('Media file', id);
    }
    
    // Clean up null project field to match schema expectations
    if (mediaFile.project === null) {
      delete mediaFile.project;
    }
    
    return mediaFile;
  }

  async startAnalysis(id: string, options: any): Promise<string> {
    const mediaFile = await this.getById(id);
    
    const analysisTypes = options.types || ['transcript'];
    const jobs: string[] = [];
    
    // Create transcription job if requested
    if (analysisTypes.includes('transcript')) {
      const transcriptJob = await this.prisma.job.create({
        data: {
          projectId: mediaFile.projectId,
          type: 'TRANSCRIBE',
          priority: options.priority || 5,
          payload: {
            mediaId: id,
            options: options.transcribeOptions || {}
          }
        }
      });
      
      jobs.push(transcriptJob.id);
      this.events.emit('job:created', { jobId: transcriptJob.id, type: 'TRANSCRIBE' });
    }
    
    // Create general analysis job for other types
    const otherTypes = analysisTypes.filter((type: string) => type !== 'transcript');
    if (otherTypes.length > 0) {
      const analysisJob = await this.prisma.job.create({
        data: {
          projectId: mediaFile.projectId,
          type: 'ANALYZE',
          priority: options.priority || 5,
          payload: {
            mediaId: id,
            options: { ...options, types: otherTypes }
          },
          dependsOn: jobs[0] // Analysis can depend on transcription
        }
      });
      
      jobs.push(analysisJob.id);
      this.events.emit('job:created', { jobId: analysisJob.id, type: 'ANALYZE' });
    }
    
    // Return the primary job ID (transcription if available, otherwise analysis)
    return jobs[0];
  }

  async generateThumbnail(id: string, options: any): Promise<Buffer> {
    const mediaFile = await this.getById(id);
    
    if (mediaFile.type !== 'VIDEO') {
      throw new ValidationError('Thumbnails can only be generated for videos');
    }
    
    const { timestamp = 0, width = 320, height = 180 } = options;
    
    return new Promise((resolve, reject) => {
      const outputPath = path.join(this.uploadDir, `thumb_${id}_${timestamp}.jpg`);
      
      ffmpeg(mediaFile.path)
        .screenshots({
          timestamps: [timestamp],
          filename: path.basename(outputPath),
          folder: path.dirname(outputPath),
          size: `${width}x${height}`
        })
        .on('end', async () => {
          try {
            const buffer = await fs.readFile(outputPath);
            await fs.unlink(outputPath); // Clean up temp file
            resolve(buffer);
          } catch (err) {
            reject(err);
          }
        })
        .on('error', reject);
    });
  }

  async getStream(id: string, quality: string): Promise<any> {
    const mediaFile = await this.getById(id);
    
    let filePath = mediaFile.path;
    
    // Use proxy if available and requested
    if (quality === 'proxy' && mediaFile.proxyPath) {
      try {
        await fs.access(mediaFile.proxyPath);
        filePath = mediaFile.proxyPath;
      } catch {
        // Proxy not available, use original
      }
    }
    
    const stats = await fs.stat(filePath);
    const fsSync = await import('fs');
    const readStream = fsSync.createReadStream(filePath);
    
    return {
      stream: readStream,
      size: stats.size,
      mimeType: this.getMimeType(filePath)
    };
  }

  async searchTranscripts(query: string, options: any = {}): Promise<any> {
    const { projectId, page = 1, limit = 20 } = options;
    
    // Simple text search in analysis field for now
    // In production, you'd want to use full-text search capabilities
    const where: any = {
      analysis: {
        path: ['transcript'],
        string_contains: query
      }
    };
    
    if (projectId) where.projectId = projectId;
    
    const [items, total] = await Promise.all([
      this.prisma.mediaFile.findMany({
        where,
        ...this.buildPaginationQuery(page, limit),
        include: {
          project: {
            select: { name: true }
          }
        }
      }),
      this.prisma.mediaFile.count({ where })
    ]);
    
    // Clean up null project fields to match schema expectations
    const cleanedItems = items.map(item => {
      const cleaned = { ...item };
      if (cleaned.project === null) {
        delete cleaned.project;
      }
      return cleaned;
    });
    
    return this.formatPaginatedResponse(cleanedItems, total, page, limit);
  }

  async delete(id: string): Promise<void> {
    const mediaFile = await this.getById(id);
    
    // Delete physical files
    try {
      await fs.unlink(mediaFile.path);
      if (mediaFile.proxyPath) {
        await fs.unlink(mediaFile.proxyPath);
      }
    } catch (error) {
      // Log but don't fail if files don't exist
      this.emitError('file-deletion', error, { mediaId: id });
    }
    
    // Delete database record
    await this.prisma.mediaFile.delete({
      where: { id }
    });
    
    this.events.emit('media:deleted', { mediaId: id });
  }
  
  private async calculateFileHash(filePath: string): Promise<string> {
    const buffer = await fs.readFile(filePath);
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }
  
  private getMediaType(filePath: string): 'VIDEO' | 'AUDIO' | 'IMAGE' {
    const ext = path.extname(filePath).toLowerCase().slice(1);
    
    if (['mp4', 'avi', 'mov', 'mkv', 'wmv', 'flv', 'webm'].includes(ext)) {
      return 'VIDEO';
    }
    if (['mp3', 'wav', 'aac', 'ogg', 'flac'].includes(ext)) {
      return 'AUDIO';
    }
    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(ext)) {
      return 'IMAGE';
    }
    
    return 'VIDEO'; // Default fallback
  }
  
  private getMimeType(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase().slice(1);
    const mimeTypes: Record<string, string> = {
      'mp4': 'video/mp4',
      'avi': 'video/x-msvideo',
      'mov': 'video/quicktime',
      'mkv': 'video/x-matroska',
      'wmv': 'video/x-ms-wmv',
      'flv': 'video/x-flv',
      'webm': 'video/webm',
      'mp3': 'audio/mpeg',
      'wav': 'audio/wav',
      'aac': 'audio/aac',
      'ogg': 'audio/ogg',
      'flac': 'audio/flac',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'bmp': 'image/bmp',
      'webp': 'image/webp'
    };
    
    return mimeTypes[ext] || 'application/octet-stream';
  }
  
  private async extractMetadata(filePath: string): Promise<VideoMetadata> {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(filePath, (err, metadata) => {
        if (err) {
          reject(err);
          return;
        }
        
        const videoStream = metadata.streams?.find(s => s.codec_type === 'video');
        const audioStream = metadata.streams?.find(s => s.codec_type === 'audio');
        
        resolve({
          duration: metadata.format?.duration || 0,
          width: videoStream?.width || 0,
          height: videoStream?.height || 0,
          fps: videoStream?.r_frame_rate ? this.parseFps(videoStream.r_frame_rate) : 0,
          bitrate: metadata.format?.bit_rate ? parseInt(metadata.format.bit_rate) : undefined,
          codec: videoStream?.codec_name || audioStream?.codec_name,
          format: metadata.format?.format_name
        });
      });
    });
  }
  
  private parseFps(rFrameRate: string): number {
    const [num, den] = rFrameRate.split('/').map(Number);
    return den ? num / den : num;
  }
  
  private async analyzeMedia(filePath: string): Promise<any> {
    // Placeholder for media analysis (transcription, scene detection, etc.)
    return {
      analyzed: true,
      timestamp: new Date().toISOString()
    };
  }
  
  private async generateProxy(mediaId: string, filePath: string): Promise<void> {
    try {
      await fs.mkdir(this.proxyDir, { recursive: true });
      
      const proxyPath = path.join(this.proxyDir, `${mediaId}_proxy.mp4`);
      
      await new Promise<void>((resolve, reject) => {
        ffmpeg(filePath)
          .videoCodec('libx264')
          .audioCodec('aac')
          .size('854x480')
          .videoBitrate('1000k')
          .audioBitrate('128k')
          .output(proxyPath)
          .on('end', resolve)
          .on('error', reject)
          .run();
      });
      
      // Update database with proxy path
      await this.prisma.mediaFile.update({
        where: { id: mediaId },
        data: { proxyPath }
      });
      
      this.events.emit('media:proxy-generated', { mediaId, proxyPath });
    } catch (error) {
      this.emitError('proxy-generation', error, { mediaId });
    }
  }
}