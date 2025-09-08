import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll } from '@jest/globals';
import { JobQueueService } from '../../services/job-queue.service.js';
import { AudioExtractionService } from '../../services/audio-extraction.service.js';
import { createMockPrisma, createMockEvents, createMockMediaFile } from '../helpers.js';
import { randomUUID } from 'crypto';
import { JobType } from '../../generated/prisma-client/index.js';
import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs/promises';
// Use process.cwd() for path resolution instead of import.meta

// Mock Python worker for testing
class MockPythonWorker {
  private process: ChildProcess | null = null;
  private isRunning = false;

  async start(): Promise<void> {
    if (this.isRunning) return;

    // Create a simple Python script that mimics the worker
    const mockWorkerScript = `
import asyncio
import json
import sys
from datetime import datetime

# Mock BullMQ job processing
class MockJob:
    def __init__(self, job_id, data):
        self.id = job_id
        self.data = data
        self.progress = 0
    
    async def updateProgress(self, progress):
        self.progress = progress
        print(f"Progress: {progress}%")

class MockWorker:
    async def process_job(self, job_data):
        """Mock job processing that returns realistic speaker analysis data"""
        try:
            audio_path = job_data.get('audioPath', '')
            provider = job_data.get('provider', 'mock')
            options = job_data.get('options', {})
            
            # Simulate processing time
            await asyncio.sleep(0.1)
            
            # Return mock speaker analysis result
            result = {
                "speakers": [
                    {
                        "id": "speaker_0",
                        "label": "Speaker 1",
                        "totalDuration": 45.2,
                        "segmentCount": 3,
                        "averageConfidence": 0.87,
                        "characteristics": {
                            "pitch": "medium",
                            "pace": "fast", 
                            "energy": "high"
                        }
                    },
                    {
                        "id": "speaker_1",
                        "label": "Speaker 2",
                        "totalDuration": 32.8,
                        "segmentCount": 2,
                        "averageConfidence": 0.82,
                        "characteristics": {
                            "pitch": "low",
                            "pace": "medium",
                            "energy": "medium"
                        }
                    }
                ],
                "segments": [
                    {
                        "id": 0,
                        "speakerId": "speaker_0",
                        "speakerLabel": "Speaker 1", 
                        "start": 0.0,
                        "end": 15.2,
                        "duration": 15.2,
                        "confidence": 0.87
                    },
                    {
                        "id": 1,
                        "speakerId": "speaker_1",
                        "speakerLabel": "Speaker 2",
                        "start": 15.2,
                        "end": 30.5,
                        "duration": 15.3,
                        "confidence": 0.82
                    }
                ],
                "totalDuration": 120.0,
                "dominantSpeaker": "speaker_0", 
                "speakerChangeFrequency": 1.2,
                "timeline": [
                    {
                        "timestamp": 0.0,
                        "speakerId": "speaker_0",
                        "speakerLabel": "Speaker 1",
                        "duration": 15.2
                    },
                    {
                        "timestamp": 15.2,
                        "speakerId": "speaker_1", 
                        "speakerLabel": "Speaker 2",
                        "duration": 15.3
                    }
                ],
                "provider": provider
            }
            
            return {"status": "success", "result": result}
            
        except Exception as e:
            return {"status": "error", "error": str(e)}

async def main():
    worker = MockWorker()
    print("Mock Python worker started", flush=True)
    
    # Listen for jobs on stdin (simplified for testing)
    while True:
        try:
            line = sys.stdin.readline()
            if not line:
                break
                
            job_data = json.loads(line.strip())
            result = await worker.process_job(job_data)
            print(json.dumps(result), flush=True)
            
        except Exception as e:
            print(json.dumps({"status": "error", "error": str(e)}), flush=True)

if __name__ == "__main__":
    asyncio.run(main())
`;

    // Write the mock worker script
    const scriptPath = path.join(process.cwd(), 'packages/backend/src/__tests__/integration', 'mock_python_worker.py');
    await fs.writeFile(scriptPath, mockWorkerScript);

    // Start the mock Python process
    this.process = spawn('python3', [scriptPath], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    this.isRunning = true;

    // Handle process events
    this.process.on('error', (error) => {
      console.error('Mock Python worker error:', error);
    });

    // Wait a bit for startup
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  async processJob(jobData: any): Promise<any> {
    if (!this.process || !this.isRunning) {
      throw new Error('Mock Python worker not running');
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Mock job timeout'));
      }, 5000);

      // Listen for response
      const onData = (data: Buffer) => {
        try {
          const result = JSON.parse(data.toString().trim());
          clearTimeout(timeout);
          this.process!.stdout!.removeListener('data', onData);
          resolve(result);
        } catch (error) {
          // Might be partial data, continue listening
        }
      };

      this.process.stdout?.on('data', onData);

      // Send job data
      this.process.stdin?.write(JSON.stringify(jobData) + '\n');
    });
  }

  async stop(): Promise<void> {
    if (this.process && this.isRunning) {
      this.process.kill();
      this.process = null;
      this.isRunning = false;
      
      // Clean up script file
      try {
        const scriptPath = path.join(process.cwd(), 'packages/backend/src/__tests__/integration', 'mock_python_worker.py');
        await fs.unlink(scriptPath);
      } catch (error) {
        // Ignore cleanup errors
      }
    }
  }
}

describe('Python Worker Integration Tests', () => {
  let jobQueue: JobQueueService;
  let audioService: AudioExtractionService;
  let mockPrisma: any;
  let mockEvents: any;
  let mockPythonWorker: MockPythonWorker;

  beforeAll(async () => {
    mockPythonWorker = new MockPythonWorker();
    await mockPythonWorker.start();
  });

  afterAll(async () => {
    await mockPythonWorker.stop();
  });

  beforeEach(async () => {
    mockPrisma = createMockPrisma();
    mockEvents = createMockEvents();
    
    jobQueue = new JobQueueService({
      prisma: mockPrisma,
      events: mockEvents
    });

    audioService = new AudioExtractionService({
      prisma: mockPrisma,
      events: mockEvents
    });

    // Start the job queue service
    await jobQueue.start();
  });

  afterEach(async () => {
    await jobQueue.stop();
    await audioService.cleanup();
  });

  describe('Python Job Queueing', () => {
    it('should enqueue Python job successfully', async () => {
      const jobData = {
        audioPath: '/test/audio.wav',
        provider: 'pyannote',
        options: {
          minSpeakerDuration: 2.0,
          maxSpeakers: 5
        },
        mediaId: randomUUID()
      };

      mockPrisma.job.create.mockResolvedValue({
        id: randomUUID(),
        type: JobType.ANALYZE,
        status: 'QUEUED'
      });

      const jobId = await jobQueue.enqueuePythonJob('speaker-analysis', jobData, 5);

      expect(jobId).toBe(randomUUID());
      expect(mockPrisma.job.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: JobType.ANALYZE,
            payload: expect.objectContaining({
              pythonQueue: 'speaker-analysis',
              ...jobData
            })
          })
        })
      );
    });

    it('should handle invalid Python queue name', async () => {
      const jobData = { audioPath: '/test/audio.wav' };

      await expect(
        jobQueue.enqueuePythonJob('invalid-queue', jobData)
      ).rejects.toThrow("Python queue 'invalid-queue' not found");
    });
  });

  describe('Python Job Processing', () => {
    it('should process Python job and return results', async () => {
      const jobData = {
        audioPath: '/test/audio.wav',
        provider: 'pyannote',
        options: {
          minSpeakerDuration: 2.0,
          maxSpeakers: 3
        },
        mediaId: randomUUID()
      };

      const result = await mockPythonWorker.processJob(jobData);

      expect(result.status).toBe('success');
      expect(result.result).toBeDefined();
      expect(result.result.provider).toBe('pyannote');
      expect(result.result.speakers).toHaveLength(2);
      expect(result.result.segments).toHaveLength(2);
      expect(result.result.totalDuration).toBe(120.0);
      expect(result.result.dominantSpeaker).toBe(randomUUID());
      
      // Verify speaker structure
      const speaker = result.result.speakers[0];
      expect(speaker).toHaveProperty('id');
      expect(speaker).toHaveProperty('label');
      expect(speaker).toHaveProperty('totalDuration');
      expect(speaker).toHaveProperty('segmentCount');
      expect(speaker).toHaveProperty('averageConfidence');
      expect(speaker).toHaveProperty('characteristics');
    });

    it('should handle different providers', async () => {
      const speechbrainJobData = {
        audioPath: '/test/audio.wav',
        provider: 'speechbrain',
        options: {}
      };

      const result = await mockPythonWorker.processJob(speechbrainJobData);

      expect(result.status).toBe('success');
      expect(result.result.provider).toBe('speechbrain');
    });

    it('should handle job processing errors', async () => {
      const invalidJobData = {
        // Missing required audioPath
        provider: 'pyannote',
        options: {}
      };

      const result = await mockPythonWorker.processJob(invalidJobData);

      expect(result.status).toBe('error');
      expect(result.error).toBeDefined();
    });
  });

  describe('Job Flow Integration', () => {
    it('should wait for Python job completion', async () => {
      // Mock database job tracking
      let jobStatus = 'QUEUED';
      let jobResult: any = null;

      mockPrisma.job.findUnique.mockImplementation(() => ({
        id: randomUUID(),
        status: jobStatus,
        result: jobResult
      }));

      // Start waiting for job completion
      const waitPromise = (jobQueue as any).waitForPythonJob(randomUUID(), 1000);

      // Simulate job completion after a delay
      setTimeout(() => {
        jobStatus = 'COMPLETED';
        jobResult = {
          speakers: [{ id: randomUUID(), label: 'Speaker 1' }],
          segments: [],
          totalDuration: 60.0
        };
      }, 100);

      const result = await waitPromise;

      expect(result).toBeDefined();
      expect(result.speakers).toHaveLength(1);
      expect(result.totalDuration).toBe(60.0);
    });

    it('should handle job timeout', async () => {
      mockPrisma.job.findUnique.mockResolvedValue({
        id: randomUUID(),
        status: 'PROCESSING',
        result: null
      });

      await expect(
        (jobQueue as any).waitForPythonJob(randomUUID(), 100)
      ).rejects.toThrow('Python job job-123 timed out');
    });

    it('should handle failed Python jobs', async () => {
      mockPrisma.job.findUnique.mockResolvedValue({
        id: randomUUID(),
        status: 'FAILED',
        error: 'Analysis failed due to invalid audio format',
        result: null
      });

      await expect(
        (jobQueue as any).waitForPythonJob(randomUUID(), 1000)
      ).rejects.toThrow('Python job job-123 failed: Analysis failed due to invalid audio format');
    });
  });

  describe('Audio Extraction Integration', () => {
    it('should use shared audio extraction for Python jobs', async () => {
      const mediaFile = createMockMediaFile({
        path: '/test/video.mp4'
      });

      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);

      // Mock audio extraction
      const mockExtractedAudio = {
        path: '/tmp/extracted_audio.wav',
        format: 'wav',
        sampleRate: 16000,
        channels: 1,
        duration: 120.0,
        size: 1024000
      };

      const extractSpy = jest.spyOn(audioService, 'extractAudio')
        .mockResolvedValue(mockExtractedAudio);

      const getCachedSpy = jest.spyOn(audioService, 'getExtractedAudio')
        .mockResolvedValue(null); // No cached audio

      // Simulate speaker analysis job that needs audio
      const options = {
        provider: 'pyannote',
        minSpeakerDuration: 2.0,
        maxSpeakers: 3
      };

      // This would normally be called by processSpeakerAnalysis
      await audioService.extractAudio(mediaFile.id, {
        format: 'wav',
        sampleRate: 16000,
        channels: 1
      });

      expect(getCachedSpy).toHaveBeenCalled();
      expect(extractSpy).toHaveBeenCalledWith(mediaFile.id, {
        format: 'wav',
        sampleRate: 16000,
        channels: 1
      });
    });

    it('should reuse cached audio for Python jobs', async () => {
      const mediaFile = createMockMediaFile();
      
      const cachedAudio = {
        path: '/tmp/cached_audio.wav',
        format: 'wav',
        sampleRate: 16000,
        channels: 1,
        duration: 120.0,
        size: 1024000
      };

      const getCachedSpy = jest.spyOn(audioService, 'getExtractedAudio')
        .mockResolvedValue(cachedAudio);

      const extractSpy = jest.spyOn(audioService, 'extractAudio')
        .mockResolvedValue(cachedAudio);

      // Get cached audio (should not trigger extraction)
      const result = await audioService.getExtractedAudio(mediaFile.id, {
        format: 'wav',
        sampleRate: 16000,
        channels: 1
      });

      expect(result).toBe(cachedAudio);
      expect(getCachedSpy).toHaveBeenCalled();
      expect(extractSpy).not.toHaveBeenCalled();
    });
  });

  describe('End-to-End Speaker Analysis Flow', () => {
    it('should complete full speaker analysis workflow', async () => {
      const mediaFile = createMockMediaFile({
        id: 'media-123',
        path: '/test/video.mp4',
        metadata: { duration: 120 }
      });

      // Mock database responses
      mockPrisma.mediaFile.findUnique.mockResolvedValue(mediaFile);
      mockPrisma.mediaFile.update.mockResolvedValue(mediaFile);
      
      // Mock job creation and completion
      mockPrisma.job.create
        .mockResolvedValueOnce({
          id: randomUUID(),
          type: 'EXTRACT',
          status: 'QUEUED'
        })
        .mockResolvedValueOnce({
          id: 'speaker-job-456',
          type: JobType.ANALYZE,
          status: 'QUEUED'
        });

      // Mock job completion tracking
      let jobCompletionCalls = 0;
      mockPrisma.job.findUnique.mockImplementation((params: any) => {
        if (params.where.id === 'speaker-job-456') {
          jobCompletionCalls++;
          if (jobCompletionCalls >= 2) {
            return {
              id: 'speaker-job-456',
              status: 'COMPLETED',
              result: {
                speakers: [
                  {
                    id: randomUUID(),
                    label: 'Speaker 1',
                    totalDuration: 75.5,
                    segmentCount: 4,
                    averageConfidence: 0.89
                  }
                ],
                segments: [
                  {
                    id: randomUUID(),
                    speakerId: randomUUID(), 
                    speakerLabel: 'Speaker 1',
                    start: 0.0,
                    end: 25.5,
                    duration: 25.5,
                    confidence: 0.89
                  }
                ],
                totalDuration: 120.0,
                dominantSpeaker: randomUUID(),
                speakerChangeFrequency: 1.5,
                timeline: []
              }
            };
          } else {
            return {
              id: 'speaker-job-456',
              status: 'PROCESSING',
              result: null
            };
          }
        }
        return null;
      });

      // Mock audio extraction
      const mockExtractedAudio = {
        path: '/tmp/test_audio.wav',
        format: 'wav',
        sampleRate: 16000,
        channels: 1,
        duration: 120.0,
        size: 1024000
      };

      jest.spyOn(audioService, 'getExtractedAudio')
        .mockResolvedValue(null); // No cached audio initially

      jest.spyOn(audioService, 'extractAudio')
        .mockResolvedValue(mockExtractedAudio);

      // Simulate the job flow creation
      const flowResult = await jobQueue.enqueueWithFlow(JobType.ANALYZE, {
        mediaId: 'media-123',
        analysisType: 'speakers',
        options: {
          provider: 'pyannote',
          maxSpeakers: 3
        }
      }, {
        requiresAudio: true,
        priority: 5
      });

      expect(flowResult.jobId).toBe('speaker-job-456');
      expect(flowResult.audioJobId).toBe(randomUUID());
      expect(flowResult.flowId).toBeDefined();

      // Verify job creation calls
      expect(mockPrisma.job.create).toHaveBeenCalledTimes(2);
      
      // First call should be for audio extraction
      expect(mockPrisma.job.create).toHaveBeenNthCalledWith(1, 
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'EXTRACT'
          })
        })
      );

      // Second call should be for speaker analysis
      expect(mockPrisma.job.create).toHaveBeenNthCalledWith(2,
        expect.objectContaining({
          data: expect.objectContaining({
            type: JobType.ANALYZE,
            dependsOn: randomUUID()
          })
        })
      );
    });
  });
});