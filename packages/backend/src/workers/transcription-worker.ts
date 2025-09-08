#!/usr/bin/env node

import { Worker } from 'bullmq';
import { PrismaClient } from '../generated/prisma-client/index.js';
import { TranscriptionService } from '../services/transcription.service.js';
import { createRedisClient } from '../config/redis.js';

const prisma = new PrismaClient();
const redis = createRedisClient();

interface TranscriptionJob {
  mediaId: string;
  options: {
    language?: string;
    provider?: 'local' | 'openai' | 'mock';
    blockSize?: number;
    maxRetries?: number;
  };
}

class TranscriptionWorker {
  private worker: Worker;
  private transcriptionService: TranscriptionService;
  
  constructor() {
    this.transcriptionService = new TranscriptionService({ 
      prisma, 
      events: { emit: () => {} } // Mock events for worker
    });
    
    this.worker = new Worker('clippy-transcription', this.processJob.bind(this), {
      connection: redis,
      concurrency: parseInt(process.env.WORKER_CONCURRENCY || '1'),
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 50 }
    });
    
    this.setupEventHandlers();
  }
  
  private async processJob(job: any) {
    const data = job.data as TranscriptionJob;
    
    console.log(`Processing transcription job ${job.id} for media ${data.mediaId}`);
    
    try {
      // Update progress
      await job.updateProgress(10);
      
      // Get media file
      const mediaFile = await prisma.mediaFile.findUnique({
        where: { id: data.mediaId }
      });
      
      if (!mediaFile) {
        throw new Error(`Media file ${data.mediaId} not found`);
      }
      
      await job.updateProgress(20);
      
      // Process transcription
      const result = await this.transcriptionService.transcribe(
        data.mediaId,
        data.options
      );
      
      await job.updateProgress(90);
      
      // Update media file with results
      await prisma.mediaFile.update({
        where: { id: data.mediaId },
        data: {
          analysis: {
            ...mediaFile.analysis as any,
            transcription: {
              ...result,
              generatedAt: new Date().toISOString()
            }
          }
        }
      });
      
      await job.updateProgress(100);
      
      console.log(`Transcription job ${job.id} completed successfully`);
      return result;
      
    } catch (error) {
      console.error(`Transcription job ${job.id} failed:`, error);
      throw error;
    }
  }
  
  private setupEventHandlers() {
    this.worker.on('completed', (job) => {
      console.log(`✓ Transcription job ${job.id} completed`);
    });
    
    this.worker.on('failed', (job, error) => {
      console.error(`✗ Transcription job ${job?.id} failed:`, error.message);
    });
    
    this.worker.on('error', (error) => {
      console.error('Transcription worker error:', error);
    });
    
    this.worker.on('stalled', (jobId) => {
      console.warn(`Transcription job ${jobId} stalled`);
    });
  }
  
  async close() {
    await this.worker.close();
    await prisma.$disconnect();
  }
}

// Start worker if run directly
if (require.main === module) {
  const worker = new TranscriptionWorker();
  
  // Graceful shutdown
  process.on('SIGTERM', async () => {
    console.log('Received SIGTERM, shutting down transcription worker...');
    await worker.close();
    process.exit(0);
  });
  
  process.on('SIGINT', async () => {
    console.log('Received SIGINT, shutting down transcription worker...');
    await worker.close();
    process.exit(0);
  });
  
  console.log(`Transcription worker started with concurrency: ${process.env.WORKER_CONCURRENCY || 1}`);
}

export { TranscriptionWorker };