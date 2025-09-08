import { BaseService } from './base.service.js';
import { JobType, JobStatus } from '@clippy/shared';
import { Queue, Worker, Job, QueueEvents, FlowProducer } from 'bullmq';
import { getRedisClient } from '../config/redis.js';
import type { Redis } from 'ioredis';

interface JobData {
  id: string;
  type: JobType;
  payload: any;
  projectId?: string;
  dependsOn?: string;
}

interface QueueStats {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: number;
}

export class JobQueueService extends BaseService {
  private queues = new Map<JobType, Queue>();
  private workers = new Map<JobType, Worker>();
  private queueEvents = new Map<JobType, QueueEvents>();
  private flowProducer: FlowProducer;
  private redis: Redis;
  private isRunning = false;

  private readonly JOB_TYPES: JobType[] = [
    JobType.IMPORT,
    JobType.TRANSCRIBE,
    JobType.ANALYZE,
    JobType.RENDER,
    JobType.PROXY,
    JobType.EXTRACT,
    JobType.COMPILE,
  ];

  // Additional Python worker queues
  private readonly PYTHON_QUEUES = ['speaker-analysis'];

  private pythonQueues = new Map<string, Queue>();

  constructor(context: any) {
    super(context);
    this.redis = getRedisClient();
    this.flowProducer = new FlowProducer({ connection: this.redis });
    this.initializeQueues();
  }

  private initializeQueues() {
    // Initialize TypeScript worker queues
    for (const jobType of this.JOB_TYPES) {
      // Create queue
      const queue = new Queue(`clippy-${jobType.toLowerCase()}`, {
        connection: this.redis,
      });
      this.queues.set(jobType, queue);

      // Create queue events listener
      const queueEvents = new QueueEvents(`clippy-${jobType.toLowerCase()}`, {
        connection: this.redis,
      });
      this.queueEvents.set(jobType, queueEvents);

      // Listen to queue events
      queueEvents.on('completed', this.handleJobCompleted.bind(this));
      queueEvents.on('failed', this.handleJobFailed.bind(this));
      queueEvents.on('progress', this.handleJobProgress.bind(this));
    }

    // Initialize Python worker queues (no workers, just queues for job submission)
    for (const queueName of this.PYTHON_QUEUES) {
      const queue = new Queue(`clippy-${queueName}`, {
        connection: this.redis,
      });
      this.pythonQueues.set(queueName, queue);

      // Create queue events listener for Python queues
      const queueEvents = new QueueEvents(`clippy-${queueName}`, {
        connection: this.redis,
      });

      // Listen to events (will be handled by Python workers)
      queueEvents.on('completed', this.handleJobCompleted.bind(this));
      queueEvents.on('failed', this.handleJobFailed.bind(this));
      queueEvents.on('progress', this.handleJobProgress.bind(this));
    }
  }

  private async handleJobCompleted(args: { jobId: string; returnvalue: any }) {
    const { jobId, returnvalue } = args;

    try {
      await this.prisma.job.update({
        where: { id: jobId },
        data: {
          status: JobStatus.COMPLETED,
          result: returnvalue,
          completedAt: new Date(),
          progress: 100,
        },
      });

      this.events.emit('job:completed', { jobId, result: returnvalue });
    } catch (error) {
      console.error(`Failed to update completed job ${jobId}:`, error);
    }
  }

  private async handleJobFailed(args: { jobId: string; failedReason: string }) {
    const { jobId, failedReason } = args;

    try {
      const job = await this.prisma.job.findUnique({ where: { id: jobId } });
      if (!job) return;

      const shouldRetry = job.retryCount < job.maxRetries;

      await this.prisma.job.update({
        where: { id: jobId },
        data: {
          status: shouldRetry ? JobStatus.RETRYING : JobStatus.FAILED,
          error: failedReason,
          retryCount: job.retryCount + 1,
        },
      });

      this.events.emit('job:failed', { jobId, error: failedReason, willRetry: shouldRetry });
    } catch (error) {
      console.error(`Failed to update failed job ${jobId}:`, error);
    }
  }

  private async handleJobProgress(args: { jobId: string; data: number | any }) {
    const { jobId, data } = args;

    try {
      const progress = typeof data === 'number' ? data : 0;

      await this.prisma.job.update({
        where: { id: jobId },
        data: { progress },
      });

      this.events.emit('job:progress', { jobId, progress });
    } catch (error) {
      console.error(`Failed to update job progress ${jobId}:`, error);
    }
  }
  async start(): Promise<void> {
    if (this.isRunning) return;

    // Start workers for each job type
    for (const jobType of this.JOB_TYPES) {
      const queue = this.queues.get(jobType)!;

      const worker = new Worker(
        `clippy-${jobType.toLowerCase()}`,
        this.createJobProcessor(jobType),
        {
          connection: this.redis,
          concurrency: this.getWorkerConcurrency(jobType),
        }
      );

      this.workers.set(jobType, worker);

      worker.on('completed', job => {
        console.log(`Job ${job.id} of type ${jobType} completed`);
      });

      worker.on('failed', (job, err) => {
        console.error(`Job ${job?.id} of type ${jobType} failed:`, err);
      });
    }

    this.isRunning = true;
    console.log('Job queue service started with BullMQ');
  }

  async stop(): Promise<void> {
    if (!this.isRunning) return;

    // Close all workers
    for (const worker of this.workers.values()) {
      await worker.close();
    }

    // Close all queue events
    for (const queueEvents of this.queueEvents.values()) {
      await queueEvents.close();
    }

    // Close all queues
    for (const queue of this.queues.values()) {
      await queue.close();
    }

    // Close Python queues
    for (const queue of this.pythonQueues.values()) {
      await queue.close();
    }

    // Close flow producer
    await this.flowProducer.close();

    this.workers.clear();
    this.queueEvents.clear();
    this.queues.clear();
    this.pythonQueues.clear();

    this.isRunning = false;
    console.log('Job queue service stopped');
  }

  async enqueue(
    type: JobType,
    payload: any,
    priority: number = 5,
    dependsOn?: string
  ): Promise<string> {
    const queue = this.queues.get(type);
    if (!queue) {
      throw this.createError(`Queue for job type ${type} not found`, 'QUEUE_NOT_FOUND', 404);
    }

    // Create job record in database first
    const dbJob = await this.prisma.job.create({
      data: {
        type,
        payload,
        priority,
        dependsOn,
        status: 'QUEUED',
        projectId: payload.projectId,
      },
    });

    const jobData: JobData = {
      id: dbJob.id,
      type,
      payload,
      projectId: payload.projectId,
      dependsOn,
    };

    // Add job to BullMQ queue
    const bullJob = await queue.add(`${type}-job`, jobData, {
      jobId: dbJob.id,
      priority: 10 - priority, // BullMQ uses higher numbers for higher priority
      removeOnComplete: 100,
      removeOnFail: 50,
      attempts: dbJob.maxRetries + 1,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
    });

    this.events.emit('job:queued', { jobId: dbJob.id, type });

    return dbJob.id;
  }

  async list(options: any = {}): Promise<any> {
    const {
      projectId,
      type,
      status,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      order = 'desc',
    } = options;

    const where: any = {};
    if (projectId) where.projectId = projectId;
    if (type) where.type = type;
    if (status) where.status = status;

    const [items, total] = await Promise.all([
      this.prisma.job.findMany({
        where,
        ...this.buildPaginationQuery(page, limit, sortBy, order),
        include: {
          project: {
            select: { name: true },
          },
        },
      }),
      this.prisma.job.count({ where }),
    ]);

    return this.formatPaginatedResponse(items, total, page, limit);
  }

  async getJob(id: string): Promise<any> {
    const job = await this.prisma.job.findUnique({
      where: { id },
      include: {
        project: {
          select: { name: true },
        },
      },
    });

    if (!job) {
      throw this.createError('Job not found', 'JOB_NOT_FOUND', 404);
    }

    return job;
  }

  async cancelJob(id: string): Promise<boolean> {
    const job = await this.prisma.job.findUnique({ where: { id } });
    if (!job) {
      throw this.createError('Job not found', 'JOB_NOT_FOUND', 404);
    }

    if (!['QUEUED', 'PROCESSING'].includes(job.status)) {
      return false; // Can't cancel completed/failed jobs
    }

    // Cancel in BullMQ
    const queue = this.queues.get(job.type);
    if (queue) {
      const bullJob = await queue.getJob(id);
      if (bullJob) {
        await bullJob.remove();
      }
    }

    // Update database
    await this.prisma.job.update({
      where: { id },
      data: {
        status: 'CANCELLED',
        completedAt: new Date(),
      },
    });

    this.events.emit('job:cancelled', { jobId: id });

    return true;
  }

  async retryJob(id: string): Promise<void> {
    const job = await this.prisma.job.findUnique({ where: { id } });
    if (!job) {
      throw this.createError('Job not found', 'JOB_NOT_FOUND', 404);
    }

    if (job.status !== 'FAILED') {
      throw this.createError('Only failed jobs can be retried', 'INVALID_JOB_STATUS', 400);
    }

    // Reset job status
    await this.prisma.job.update({
      where: { id },
      data: {
        status: 'QUEUED',
        error: null,
        retryCount: 0,
        progress: 0,
        startedAt: null,
        completedAt: null,
      },
    });

    // Re-add to queue
    const queue = this.queues.get(job.type);
    if (queue) {
      const jobData: JobData = {
        id: job.id,
        type: job.type,
        payload: job.payload,
        projectId: job.projectId || undefined,
      };

      await queue.add(`${job.type}-job`, jobData, {
        jobId: job.id,
        priority: 10 - job.priority,
      });
    }

    this.events.emit('job:retried', { jobId: id });
  }

  /**
   * Create a job flow with audio extraction dependency
   */
  async enqueueWithAudioExtraction(
    type: JobType,
    payload: any,
    priority: number = 5,
    audioFormats?: any[]
  ): Promise<{ jobId: string; audioJobId: string; flowId: string }> {
    if (!['TRANSCRIBE', 'ANALYZE'].includes(type)) {
      throw this.createError(
        'Audio extraction flows only supported for TRANSCRIBE and ANALYZE jobs',
        'INVALID_JOB_TYPE',
        400
      );
    }

    const { mediaId } = payload;
    if (!mediaId) {
      throw this.createError('mediaId required for audio extraction flow', 'MISSING_MEDIA_ID', 400);
    }

    // Create job records in database first
    const audioJobData = await this.prisma.job.create({
      data: {
        type: 'EXTRACT',
        payload: {
          mediaId,
          extractType: 'audio',
          options: { formats: audioFormats },
        },
        priority: Math.max(priority + 2, 8), // Higher priority for audio extraction
        status: 'QUEUED',
        projectId: payload.projectId,
      },
    });

    const mainJobData = await this.prisma.job.create({
      data: {
        type,
        payload,
        priority,
        dependsOn: audioJobData.id,
        status: 'QUEUED',
        projectId: payload.projectId,
      },
    });

    // Create BullMQ flow
    const flowTree = {
      name: `${type.toLowerCase()}-with-audio`,
      queueName: `clippy-${type.toLowerCase()}`,
      data: {
        id: mainJobData.id,
        type,
        payload,
        projectId: payload.projectId,
      },
      opts: {
        jobId: mainJobData.id,
        priority: 10 - priority,
      },
      children: [
        {
          name: 'audio-extraction',
          queueName: 'clippy-extract',
          data: {
            id: audioJobData.id,
            type: 'EXTRACT',
            payload: {
              mediaId,
              extractType: 'audio',
              options: { formats: audioFormats },
            },
            projectId: payload.projectId,
          },
          opts: {
            jobId: audioJobData.id,
            priority: 10 - Math.max(priority + 2, 8),
          },
        },
      ],
    };

    const flow = await this.flowProducer.add(flowTree);

    this.events.emit('job:flow-created', {
      flowId: flow.job.id,
      audioJobId: audioJobData.id,
      mainJobId: mainJobData.id,
      type,
    });

    return {
      jobId: mainJobData.id,
      audioJobId: audioJobData.id,
      flowId: flow.job.id || 'unknown',
    };
  }

  /**
   * Enhanced enqueue method that can use flows for audio-dependent jobs
   */
  async enqueueWithFlow(
    type: JobType,
    payload: any,
    options: {
      priority?: number;
      dependsOn?: string;
      requiresAudio?: boolean;
      audioFormats?: any[];
    } = {}
  ): Promise<{ jobId: string; audioJobId?: string; flowId?: string }> {
    const { priority = 5, requiresAudio = false, audioFormats } = options;

    // Check if this job type needs audio and audio extraction is required
    if (requiresAudio && ['TRANSCRIBE', 'ANALYZE'].includes(type)) {
      const flowResult = await this.enqueueWithAudioExtraction(
        type,
        payload,
        priority,
        audioFormats
      );
      return flowResult;
    }

    // Fall back to regular enqueue for jobs that don't need audio
    const jobId = await this.enqueue(type, payload, priority, options.dependsOn);
    return { jobId };
  }

  /**
   * Enqueue job to Python worker
   */
  async enqueuePythonJob(queueName: string, jobData: any, priority: number = 5): Promise<string> {
    const pythonQueue = this.pythonQueues.get(queueName);
    if (!pythonQueue) {
      throw this.createError(
        `Python queue '${queueName}' not found`,
        'PYTHON_QUEUE_NOT_FOUND',
        404
      );
    }

    // Create job record in database first
    const dbJob = await this.prisma.job.create({
      data: {
        type: 'ANALYZE', // Use ANALYZE type for all Python analysis jobs
        payload: {
          pythonQueue: queueName,
          ...jobData,
        },
        priority,
        status: 'QUEUED',
        projectId: jobData.projectId,
      },
    });

    // Add job to Python queue
    const bullJob = await pythonQueue.add(
      `${queueName}-job`,
      {
        ...jobData,
        jobId: dbJob.id,
      },
      {
        jobId: dbJob.id,
        priority: 10 - priority,
        removeOnComplete: 100,
        removeOnFail: 50,
        attempts: dbJob.maxRetries + 1,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      }
    );

    this.events.emit('python-job:queued', {
      jobId: dbJob.id,
      queueName,
      pythonJobId: bullJob.id,
    });

    return dbJob.id;
  }

  /**
   * Wait for Python job to complete and return result
   */
  private async waitForPythonJob(jobId: string, timeoutMs: number = 300000): Promise<any> {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      const timeout = setTimeout(() => {
        reject(new Error(`Python job ${jobId} timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      const checkJob = async () => {
        try {
          const dbJob = await this.prisma.job.findUnique({
            where: { id: jobId },
          });

          if (!dbJob) {
            clearTimeout(timeout);
            reject(new Error(`Python job ${jobId} not found`));
            return;
          }

          if (dbJob.status === 'COMPLETED') {
            clearTimeout(timeout);
            resolve(dbJob.result);
            return;
          }

          if (dbJob.status === 'FAILED') {
            clearTimeout(timeout);
            reject(new Error(`Python job ${jobId} failed: ${dbJob.error}`));
            return;
          }

          // Still processing, check again
          if (Date.now() - startTime < timeoutMs) {
            setTimeout(checkJob, 1000); // Check every second
          }
        } catch (error) {
          clearTimeout(timeout);
          reject(error);
        }
      };

      checkJob();
    });
  }

  async getJobLogs(id: string): Promise<string[]> {
    const job = await this.prisma.job.findUnique({ where: { id } });
    if (!job) {
      throw this.createError('Job not found', 'JOB_NOT_FOUND', 404);
    }

    // For now, return basic info - in production you'd integrate with a logging system
    const logs: string[] = [
      `Job ${id} created at ${job.createdAt}`,
      `Job type: ${job.type}`,
      `Status: ${job.status}`,
      `Priority: ${job.priority}`,
      `Progress: ${job.progress}%`,
    ];

    if (job.startedAt) {
      logs.push(`Started at: ${job.startedAt}`);
    }

    if (job.completedAt) {
      logs.push(`Completed at: ${job.completedAt}`);
    }

    if (job.error) {
      logs.push(`Error: ${job.error}`);
    }

    return logs;
  }

  async getQueueStats(): Promise<any> {
    const stats: Record<JobType, QueueStats> = {} as any;

    for (const [jobType, queue] of this.queues) {
      const waiting = await queue.getWaiting();
      const active = await queue.getActive();
      const completed = await queue.getCompleted();
      const failed = await queue.getFailed();
      const delayed = await queue.getDelayed();
      const paused = await queue.isPaused();

      stats[jobType] = {
        waiting: waiting.length,
        active: active.length,
        completed: completed.length,
        failed: failed.length,
        delayed: delayed.length,
        paused: paused ? 1 : 0,
      };
    }

    // Get database stats
    const dbStats = await this.prisma.job.groupBy({
      by: ['status'],
      _count: true,
    });

    const summary = dbStats.reduce(
      (acc, stat) => {
        acc[stat.status.toLowerCase()] = stat._count;
        return acc;
      },
      {} as Record<string, number>
    );

    return {
      queues: stats,
      summary: {
        queued: summary.queued || 0,
        processing: summary.processing || 0,
        completed: summary.completed || 0,
        failed: summary.failed || 0,
        cancelled: summary.cancelled || 0,
        retrying: summary.retrying || 0,
      },
      workers: {
        active: this.workers.size,
        types: Array.from(this.workers.keys()),
      },
    };
  }

  private createJobProcessor(type: JobType) {
    return async (job: Job<JobData>) => {
      const { id, payload } = job.data;

      // Update job status to processing
      await this.prisma.job.update({
        where: { id },
        data: {
          status: 'PROCESSING',
          startedAt: new Date(),
        },
      });

      this.events.emit('job:started', { jobId: id, type });

      try {
        let result;

        // Process different job types
        switch (type) {
          case 'IMPORT':
            result = await this.processImportJob(job);
            break;
          case 'TRANSCRIBE':
            result = await this.processTranscribeJob(job);
            break;
          case 'ANALYZE':
            result = await this.processAnalyzeJob(job);
            break;
          case 'RENDER':
            result = await this.processRenderJob(job);
            break;
          case 'PROXY':
            result = await this.processProxyJob(job);
            break;
          case 'EXTRACT':
            result = await this.processExtractJob(job);
            break;
          case 'COMPILE':
            result = await this.processCompileJob(job);
            break;
          default:
            throw new Error(`Unknown job type: ${type}`);
        }

        return result;
      } catch (error) {
        console.error(`Job ${id} failed:`, error);
        throw error;
      }
    };
  }

  private getWorkerConcurrency(type: JobType): number {
    const concurrencyMap: Record<JobType, number> = {
      IMPORT: 2,
      TRANSCRIBE: 1, // CPU intensive
      ANALYZE: 2,
      RENDER: 1, // CPU intensive
      PROXY: 2,
      EXTRACT: 3,
      COMPILE: 1,
    };

    return concurrencyMap[type] || 1;
  }

  // Job processors - these will be implemented with actual functionality
  private async processImportJob(job: Job<JobData>): Promise<any> {
    // TODO: Implement media import processing
    await job.updateProgress(50);
    await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate work
    await job.updateProgress(100);
    return { status: 'imported', message: 'Media import completed' };
  }

  private async processTranscribeJob(job: Job<JobData>): Promise<any> {
    const { payload } = job.data;
    const { mediaId, options = {} } = payload;

    if (!mediaId) {
      throw new Error('Missing mediaId in transcription job payload');
    }

    // Import transcription service
    const { TranscriptionService } = await import('./transcription.service.js');
    const transcriptionService = new TranscriptionService({
      prisma: this.prisma,
      events: this.events,
    });

    try {
      // Start transcription
      await job.updateProgress(10);
      const result = await transcriptionService.transcribe(mediaId, {
        ...options,
        outputFormats: ['json', 'vtt', 'srt', 'text'],
      });

      await job.updateProgress(100);

      return {
        status: 'transcribed',
        mediaId,
        transcript: result.text,
        language: result.language,
        duration: result.duration,
        segments: result.segments.length,
        outputFormats: ['json', 'vtt', 'srt', 'text'],
      };
    } catch (error) {
      console.error(`Transcription job failed for media ${mediaId}:`, error);
      throw error;
    }
  }

  private async processAnalyzeJob(job: Job<JobData>): Promise<any> {
    const { payload } = job.data;
    const { mediaId, analysisType = 'general', options = {} } = payload;

    if (!mediaId) {
      throw new Error('Missing mediaId in analysis job payload');
    }

    try {
      let result;

      switch (analysisType) {
        case 'speakers':
          result = await this.processSpeakerAnalysis(job, mediaId, options);
          break;
        case 'scenes':
          result = await this.processSceneAnalysis(job, mediaId, options);
          break;
        case 'audio':
          result = await this.processAudioAnalysis(job, mediaId, options);
          break;
        case 'general':
        default:
          result = await this.processGeneralAnalysis(job, mediaId, options);
          break;
      }

      return {
        status: 'analyzed',
        mediaId,
        analysisType,
        ...result,
      };
    } catch (error) {
      console.error(`Analysis job failed for media ${mediaId}:`, error);
      throw error;
    }
  }

  private async processSpeakerAnalysis(
    job: Job<JobData>,
    mediaId: string,
    options: any
  ): Promise<any> {
    const provider = options.provider || 'mock';

    if (provider === 'mock') {
      // Handle mock provider in TypeScript
      const { SpeakerAnalysisService } = await import('./speaker-analysis.service.js');
      const speakerService = new SpeakerAnalysisService({
        prisma: this.prisma,
        events: this.events,
      });

      await job.updateProgress(10);

      const result = await speakerService.analyzeSpeakers(mediaId, {
        ...options,
        provider: 'mock',
      });

      await job.updateProgress(100);

      return {
        speakers: result.speakers,
        segments: result.segments.length,
        totalDuration: result.totalDuration,
        dominantSpeaker: result.dominantSpeaker,
        speakerChangeFrequency: result.speakerChangeFrequency,
      };
    } else {
      // Delegate to Python worker for PyAnnote/SpeechBrain
      await job.updateProgress(10);

      // Get audio file path using audio extraction service
      const { AudioExtractionService } = await import('./audio-extraction.service.js');
      const audioService = new AudioExtractionService({
        prisma: this.prisma,
        events: this.events,
      });

      // Get cached audio or extract it
      let extractedAudio = await audioService.getExtractedAudio(mediaId, {
        format: 'wav',
        sampleRate: 16000,
        channels: 1,
      });

      if (!extractedAudio) {
        // Extract audio if not cached
        extractedAudio = await audioService.extractAudio(mediaId, {
          format: 'wav',
          sampleRate: 16000,
          channels: 1,
        });
      }

      await job.updateProgress(30);

      // Queue Python job for speaker analysis
      const pythonJobId = await this.enqueuePythonJob('speaker-analysis', {
        audioPath: extractedAudio.path,
        provider: provider,
        options: options,
        mediaId: mediaId,
      });

      await job.updateProgress(50);

      // Wait for Python job to complete
      const pythonResult = await this.waitForPythonJob(pythonJobId);

      await job.updateProgress(100);

      return {
        speakers: pythonResult.speakers,
        segments: pythonResult.segments.length,
        totalDuration: pythonResult.totalDuration,
        dominantSpeaker: pythonResult.dominantSpeaker,
        speakerChangeFrequency: pythonResult.speakerChangeFrequency,
        provider: pythonResult.provider,
      };
    }
  }

  private async processSceneAnalysis(
    job: Job<JobData>,
    mediaId: string,
    options: any
  ): Promise<any> {
    // TODO: Implement scene detection analysis
    await job.updateProgress(33);
    await new Promise(resolve => setTimeout(resolve, 1000));
    await job.updateProgress(66);
    await new Promise(resolve => setTimeout(resolve, 1000));
    await job.updateProgress(100);
    return { scenes: [], sceneCount: 0 };
  }

  private async processAudioAnalysis(
    job: Job<JobData>,
    mediaId: string,
    options: any
  ): Promise<any> {
    // TODO: Implement audio level analysis
    await job.updateProgress(50);
    await new Promise(resolve => setTimeout(resolve, 1000));
    await job.updateProgress(100);
    return { audioLevels: [], peakLevels: [] };
  }

  private async processGeneralAnalysis(
    job: Job<JobData>,
    mediaId: string,
    options: any
  ): Promise<any> {
    // TODO: Implement general media analysis
    await job.updateProgress(33);
    await new Promise(resolve => setTimeout(resolve, 500));
    await job.updateProgress(66);
    await new Promise(resolve => setTimeout(resolve, 500));
    await job.updateProgress(100);
    return { metadata: {}, analysis: 'completed' };
  }

  private async processRenderJob(job: Job<JobData>): Promise<any> {
    // TODO: Implement video rendering with FFmpeg
    for (let i = 0; i <= 100; i += 10) {
      await job.updateProgress(i);
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    return { status: 'rendered', outputPath: '/path/to/output.mp4' };
  }

  private async processProxyJob(job: Job<JobData>): Promise<any> {
    // TODO: Implement proxy generation
    await job.updateProgress(50);
    await new Promise(resolve => setTimeout(resolve, 1000));
    await job.updateProgress(100);
    return { status: 'proxy_created', proxyPath: '/path/to/proxy.mp4' };
  }

  private async processExtractJob(job: Job<JobData>): Promise<any> {
    const { payload } = job.data;
    const { mediaId, extractType = 'clip', options = {} } = payload;

    if (!mediaId) {
      throw new Error('Missing mediaId in extract job payload');
    }

    try {
      let result;

      switch (extractType) {
        case 'audio':
          result = await this.processAudioExtraction(job, mediaId, options);
          break;
        case 'clip':
          result = await this.processClipExtraction(job, mediaId, options);
          break;
        case 'frames':
          result = await this.processFrameExtraction(job, mediaId, options);
          break;
        default:
          throw new Error(`Unknown extract type: ${extractType}`);
      }

      return {
        status: 'extracted',
        mediaId,
        extractType,
        ...result,
      };
    } catch (error) {
      console.error(`Extract job failed for media ${mediaId}:`, error);
      throw error;
    }
  }

  private async processAudioExtraction(
    job: Job<JobData>,
    mediaId: string,
    options: any
  ): Promise<any> {
    // Import audio extraction service
    const { AudioExtractionService } = await import('./audio-extraction.service.js');
    const audioService = new AudioExtractionService({
      prisma: this.prisma,
      events: this.events,
    });

    await job.updateProgress(10);

    // Pre-warm audio in multiple formats for future use
    const formats = options.formats || [
      // Standard transcription format (Whisper)
      { format: 'wav', sampleRate: 16000, channels: 1 },
      // High quality for speaker analysis
      { format: 'wav', sampleRate: 44100, channels: 1 },
    ];

    const extractedAudios = await audioService.preWarmAudio(mediaId, formats);

    await job.updateProgress(100);

    return {
      extractedFormats: extractedAudios.length,
      totalSize: extractedAudios.reduce((sum, audio) => sum + audio.size, 0),
      formats: extractedAudios.map(audio => ({
        format: audio.format,
        sampleRate: audio.sampleRate,
        channels: audio.channels,
        duration: audio.duration,
      })),
    };
  }

  private async processClipExtraction(
    job: Job<JobData>,
    mediaId: string,
    options: any
  ): Promise<any> {
    // TODO: Implement actual clip extraction
    await job.updateProgress(100);
    return { clipPath: '/path/to/clip.mp4' };
  }

  private async processFrameExtraction(
    job: Job<JobData>,
    mediaId: string,
    options: any
  ): Promise<any> {
    // TODO: Implement frame extraction
    await job.updateProgress(100);
    return { frames: [] };
  }

  private async processCompileJob(job: Job<JobData>): Promise<any> {
    // TODO: Implement intelligent compilation
    await job.updateProgress(50);
    await new Promise(resolve => setTimeout(resolve, 2000));
    await job.updateProgress(100);
    return { status: 'compiled', highlights: [] };
  }
}
