#!/usr/bin/env node

import { Worker } from 'bullmq';
import { PrismaClient } from '../generated/prisma-client/index.js';
import { AudioExtractionService } from '../services/audio-extraction.service.js';
import { createRedisClient } from '../config/redis.js';

const prisma = new PrismaClient();
const redis = createRedisClient();

interface AudioExtractionJob {
  mediaId: string;
  options: {
    format?: 'wav' | 'mp3';
    sampleRate?: number;
    channels?: number;
    bitrate?: number;
    normalize?: boolean;
  };
}

class AudioExtractionWorker {
  private worker: Worker;
  private audioService: AudioExtractionService;
  
  constructor() {
    this.audioService = new AudioExtractionService({ 
      prisma, 
      events: { emit: () => {} } // Mock events for worker
    });
    
    this.worker = new Worker('clippy-audio-extraction', this.processJob.bind(this), {
      connection: redis,
      concurrency: parseInt(process.env.WORKER_CONCURRENCY || '2'),
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 50 }
    });
    
    this.setupEventHandlers();
  }
  
  private async processJob(job: any) {
    const data = job.data as AudioExtractionJob;
    
    console.log(`Processing audio extraction job ${job.id} for media ${data.mediaId}`);
    
    try {
      // Update progress
      await job.updateProgress(10);
      
      // Extract audio using service
      const result = await this.audioService.extractAudio(data.mediaId, data.options);
      
      await job.updateProgress(90);
      
      // Update job progress
      await job.updateProgress(100);
      
      console.log(`Audio extraction job ${job.id} completed successfully`);
      return {
        audioPath: result.path,
        duration: result.duration,
        sampleRate: result.sampleRate,
        channels: result.channels,
        format: result.format
      };
      
    } catch (error) {
      console.error(`Audio extraction job ${job.id} failed:`, error);
      throw error;
    }
  }
  
  private setupEventHandlers() {
    this.worker.on('completed', (job) => {
      console.log(`✓ Audio extraction job ${job.id} completed`);
    });
    
    this.worker.on('failed', (job, error) => {
      console.error(`✗ Audio extraction job ${job?.id} failed:`, error.message);
    });
    
    this.worker.on('error', (error) => {
      console.error('Audio extraction worker error:', error);
    });
    
    this.worker.on('stalled', (jobId) => {
      console.warn(`Audio extraction job ${jobId} stalled`);
    });
  }
  
  async close() {
    await this.worker.close();
    await prisma.$disconnect();
  }
}

// Start worker if run directly
if (require.main === module) {
  const worker = new AudioExtractionWorker();
  
  // Graceful shutdown
  process.on('SIGTERM', async () => {
    console.log('Received SIGTERM, shutting down audio extraction worker...');
    await worker.close();
    process.exit(0);
  });
  
  process.on('SIGINT', async () => {
    console.log('Received SIGINT, shutting down audio extraction worker...');
    await worker.close();
    process.exit(0);
  });
  
  console.log(`Audio extraction worker started with concurrency: ${process.env.WORKER_CONCURRENCY || 2}`);
}

export { AudioExtractionWorker };