# Clippy Async Processing Flow Documentation

## Overview
This document describes the asynchronous processing architecture for handling long-running operations like transcription, video conversion, analysis, and rendering.

## Processing Flow Diagram

```mermaid
sequenceDiagram
    participant Client as MCP/Web Client
    participant API as API Layer
    participant Queue as Job Queue
    participant Worker as Worker Pool
    participant DB as Database
    participant FS as File System
    
    Client->>API: Submit Task (transcribe, render, etc.)
    API->>Queue: Enqueue Job
    Queue->>DB: Store Job Details
    API-->>Client: Return Job ID
    
    Queue->>Worker: Assign Job to Worker
    Worker->>DB: Update Status: processing
    Worker->>FS: Read Media Files
    
    loop Processing
        Worker->>DB: Update Progress
        Worker-->>API: Emit Progress Event
        API-->>Client: WebSocket Update
    end
    
    Worker->>FS: Write Output
    Worker->>DB: Store Results
    Worker->>DB: Update Status: completed
    Worker-->>API: Emit Complete Event
    API-->>Client: WebSocket Notification
    
    Client->>API: Get Job Result
    API->>DB: Fetch Result
    API-->>Client: Return Output
```

## Job Types and Workflows

### 1. Transcription Workflow
```yaml
Job Type: transcribe
Priority: 4 (Normal)
Steps:
  1. Extract audio from video
  2. Split audio into chunks (30-second segments)
  3. Process chunks in parallel
  4. Merge results with timing alignment
  5. Store transcript in database
  6. Update full-text search index

Dependencies: None
Estimated Time: 5-10% of media duration
Parallelizable: Yes (chunk processing)
```

### 2. Media Analysis Workflow
```yaml
Job Type: analyze
Priority: 3 (Normal-Low)
Steps:
  1. Scene detection (visual analysis)
  2. Audio level analysis
  3. Speaker diarization
  4. Silence detection
  5. Generate thumbnails
  6. Store analysis results

Dependencies: May depend on transcription
Estimated Time: 10-15% of media duration
Parallelizable: Yes (different analysis types)
```

### 3. Render Workflow
```yaml
Job Type: render
Priority: 2 (High)
Steps:
  1. Load edit timeline
  2. Build FFmpeg filter graph
  3. Prepare source media
  4. Execute render process
  5. Monitor progress
  6. Verify output
  7. Update database

Dependencies: All source media must be available
Estimated Time: 50-200% of output duration
Parallelizable: Limited (segment rendering possible)
```

### 4. Proxy Generation Workflow
```yaml
Job Type: proxy
Priority: 7 (Low)
Steps:
  1. Check if proxy exists
  2. Determine optimal proxy settings
  3. Transcode to lower resolution
  4. Generate keyframe index
  5. Store proxy path

Dependencies: None
Estimated Time: 20-30% of media duration
Parallelizable: Yes (multiple files)
```

### 5. Batch Import Workflow
```yaml
Job Type: batch_import
Priority: 5 (Normal)
Steps:
  1. Validate all file paths
  2. Queue individual import jobs
  3. Generate checksums
  4. Extract metadata
  5. Queue proxy generation (low priority)
  6. Queue analysis (if requested)

Dependencies: Chained - proxy/analysis depend on import
Estimated Time: Variable
Parallelizable: Yes (file level)
```

## Job State Machine

```
        ┌─────────┐
        │ QUEUED  │
        └────┬────┘
             │ Worker available
        ┌────▼────┐
        │PROCESSING│◄────┐
        └────┬────┘      │
             │           │ Retry
    ┌────────┼────────┐  │
    │        │        │  │
┌───▼──┐ ┌──▼───┐ ┌──▼──┴─┐
│FAILED│ │COMPLETED│ │RETRYING│
└──────┘ └────────┘ └────────┘
    │                     ▲
    └─────────────────────┘
         Max retries
```

## Priority Queue Implementation

```typescript
class PriorityJobQueue {
  private queues: Map<number, Job[]> = new Map();
  
  async enqueue(job: Job): Promise<void> {
    const priority = job.priority;
    
    if (!this.queues.has(priority)) {
      this.queues.set(priority, []);
    }
    
    this.queues.get(priority)!.push(job);
    await this.persistQueue();
    this.notifyWorkers();
  }
  
  async dequeue(): Promise<Job | null> {
    // Get highest priority job
    for (let priority = 1; priority <= 9; priority++) {
      const queue = this.queues.get(priority);
      if (queue && queue.length > 0) {
        const job = queue.shift()!;
        
        // Check dependencies
        if (await this.areDependenciesMet(job)) {
          return job;
        } else {
          // Re-queue if dependencies not met
          queue.push(job);
        }
      }
    }
    
    return null;
  }
}
```

## Worker Pool Architecture

### Worker Types
- **Transcription Workers**: 2-4 instances, CPU-bound
- **Analysis Workers**: 2-3 instances, mixed CPU/IO
- **Render Workers**: 1-2 instances, CPU/GPU intensive
- **Proxy Workers**: 2-3 instances, IO-bound

### Resource Allocation
```typescript
interface WorkerConfig {
  type: string;
  minInstances: number;
  maxInstances: number;
  maxMemoryMB: number;
  maxCPUPercent: number;
  idleTimeoutMs: number;
}

const workerConfigs: Record<string, WorkerConfig> = {
  transcription: {
    type: 'transcription',
    minInstances: 1,
    maxInstances: 4,
    maxMemoryMB: 2048,
    maxCPUPercent: 80,
    idleTimeoutMs: 60000
  },
  render: {
    type: 'render',
    minInstances: 0,
    maxInstances: 2,
    maxMemoryMB: 4096,
    maxCPUPercent: 100,
    idleTimeoutMs: 30000
  }
};
```

## Progress Tracking

### Real-time Updates
```typescript
interface ProgressTracker {
  private progressMap: Map<string, ProgressUpdate>;
  private subscribers: Map<string, Set<ProgressCallback>>;
  
  async updateProgress(jobId: string, update: ProgressUpdate): Promise<void> {
    // Store in memory
    this.progressMap.set(jobId, update);
    
    // Persist to database (throttled)
    await this.throttledDbUpdate(jobId, update);
    
    // Notify subscribers
    this.notifySubscribers(jobId, update);
    
    // Broadcast via WebSocket
    await this.broadcastUpdate(jobId, update);
  }
  
  subscribe(jobId: string, callback: ProgressCallback): Unsubscribe {
    if (!this.subscribers.has(jobId)) {
      this.subscribers.set(jobId, new Set());
    }
    
    this.subscribers.get(jobId)!.add(callback);
    
    return () => {
      this.subscribers.get(jobId)?.delete(callback);
    };
  }
}
```

### Progress Calculation
```typescript
class ProgressCalculator {
  calculateTranscriptionProgress(processed: number, total: number): number {
    return Math.round((processed / total) * 100);
  }
  
  calculateRenderProgress(frame: number, totalFrames: number): number {
    return Math.round((frame / totalFrames) * 100);
  }
  
  estimateTimeRemaining(progress: number, elapsedMs: number): number {
    if (progress === 0) return -1;
    
    const totalEstimated = (elapsedMs / progress) * 100;
    return Math.round((totalEstimated - elapsedMs) / 1000);
  }
}
```

## Dependency Management

### Complex Job Dependencies
```typescript
interface DependencyGraph {
  async createWorkflow(steps: WorkflowStep[]): Promise<string> {
    const workflowId = generateId();
    const jobs: Job[] = [];
    
    for (const step of steps) {
      const job = await this.createJob(step);
      
      if (step.dependsOn) {
        job.dependsOn = step.dependsOn.map(s => 
          jobs.find(j => j.name === s)?.id
        ).filter(Boolean);
      }
      
      jobs.push(job);
    }
    
    // Topological sort to validate
    this.validateDependencies(jobs);
    
    // Enqueue in dependency order
    await this.enqueueWorkflow(jobs);
    
    return workflowId;
  }
}
```

### Example: Complete Video Processing Workflow
```typescript
const videoProcessingWorkflow = {
  name: "Complete Video Processing",
  steps: [
    {
      name: "import",
      type: "import",
      priority: 5
    },
    {
      name: "proxy",
      type: "proxy",
      priority: 7,
      dependsOn: ["import"]
    },
    {
      name: "transcribe",
      type: "transcribe",
      priority: 4,
      dependsOn: ["import"]
    },
    {
      name: "analyze",
      type: "analyze",
      priority: 3,
      dependsOn: ["import", "transcribe"]
    },
    {
      name: "generate_clips",
      type: "compile",
      priority: 3,
      dependsOn: ["analyze"]
    },
    {
      name: "render_preview",
      type: "render",
      priority: 2,
      dependsOn: ["generate_clips"]
    }
  ]
};
```

## Error Recovery Strategies

### Retry Logic
```typescript
class RetryStrategy {
  private readonly backoffMs = [1000, 5000, 15000, 60000];
  
  async shouldRetry(job: Job, error: Error): Promise<boolean> {
    // Don't retry user errors
    if (error.code === 'INVALID_INPUT') return false;
    
    // Don't retry if max retries reached
    if (job.retryCount >= job.maxRetries) return false;
    
    // Retry transient errors
    const transientErrors = ['EAGAIN', 'EBUSY', 'ETIMEDOUT', 'ECONNRESET'];
    return transientErrors.includes(error.code || '');
  }
  
  getRetryDelay(retryCount: number): number {
    return this.backoffMs[Math.min(retryCount, this.backoffMs.length - 1)];
  }
}
```

### Partial Result Handling
```typescript
class PartialResultHandler {
  async savePartialResult(job: Job, result: any): Promise<void> {
    // Save what we have so far
    await this.db.update('jobs', job.id, {
      partial_result: result,
      partial_progress: job.progress
    });
    
    // Mark as partial completion
    job.status = 'partial';
    
    // Allow resumption
    job.resumable = true;
  }
  
  async resume(jobId: string): Promise<void> {
    const job = await this.getJob(jobId);
    
    if (!job.resumable) {
      throw new Error('Job not resumable');
    }
    
    // Start from last checkpoint
    job.resumeFrom = job.partial_progress;
    await this.enqueue(job);
  }
}
```

## Performance Considerations

### Batch Processing Optimization
- Group similar operations together
- Share resources between related jobs
- Pipeline stages for streaming operations
- Use connection pooling for external services

### Memory Management
- Stream large files instead of loading into memory
- Use memory-mapped files for random access
- Implement garbage collection triggers
- Monitor worker memory usage

### Concurrency Control
```typescript
class ConcurrencyLimiter {
  private semaphores: Map<string, Semaphore> = new Map();
  
  async acquire(resource: string, count: number = 1): Promise<Release> {
    if (!this.semaphores.has(resource)) {
      this.semaphores.set(resource, new Semaphore(this.getLimit(resource)));
    }
    
    return await this.semaphores.get(resource)!.acquire(count);
  }
  
  private getLimit(resource: string): number {
    const limits: Record<string, number> = {
      'ffmpeg': 3,      // Max 3 concurrent FFmpeg processes
      'whisper': 2,     // Max 2 concurrent transcriptions
      'disk_io': 5,     // Max 5 concurrent disk operations
      'network': 10     // Max 10 concurrent network requests
    };
    
    return limits[resource] || 5;
  }
}
```

## Monitoring and Observability

### Metrics Collection
```typescript
interface JobMetrics {
  jobId: string;
  type: string;
  startTime: Date;
  endTime?: Date;
  duration?: number;
  cpuTime?: number;
  memoryPeak?: number;
  ioOperations?: number;
  errorCount: number;
  retryCount: number;
}
```

### Health Checks
```typescript
class HealthMonitor {
  async checkHealth(): Promise<HealthStatus> {
    return {
      queue: {
        size: await this.getQueueSize(),
        oldestJob: await this.getOldestJobAge(),
        blockedJobs: await this.getBlockedJobs()
      },
      workers: {
        active: this.getActiveWorkers(),
        idle: this.getIdleWorkers(),
        failed: this.getFailedWorkers()
      },
      resources: {
        cpuUsage: await this.getCPUUsage(),
        memoryUsage: await this.getMemoryUsage(),
        diskSpace: await this.getDiskSpace()
      }
    };
  }
}
```