import { spawn, ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import { join, resolve } from 'path';
import * as path from 'path';

export interface WorkerConfig {
  id: string;
  type: 'python' | 'typescript';
  script: string;
  queue: string;
  concurrency?: number;
  args?: string[];
  env?: Record<string, string>;
}

export interface WorkerInstance {
  id: string;
  config: WorkerConfig;
  process: ChildProcess;
  status: 'starting' | 'running' | 'stopping' | 'stopped' | 'failed';
  startTime: Date;
  restarts: number;
  lastError?: string;
}

export class WorkerManagerService extends EventEmitter {
  private workers = new Map<string, WorkerInstance>();
  private maxRestarts = 3;
  private restartDelay = 5000; // 5 seconds
  
  constructor() {
    super();
    this.setupGracefulShutdown();
  }
  
  /**
   * Start a worker with the given configuration
   */
  async startWorker(config: WorkerConfig): Promise<string> {
    if (this.workers.has(config.id)) {
      throw new Error(`Worker ${config.id} already exists`);
    }
    
    console.log(`Starting ${config.type} worker: ${config.id}`);
    
    const worker: WorkerInstance = {
      id: config.id,
      config,
      process: null as any,
      status: 'starting',
      startTime: new Date(),
      restarts: 0
    };
    
    this.workers.set(config.id, worker);
    
    try {
      worker.process = await this.spawnWorker(config);
      this.setupWorkerHandlers(worker);
      worker.status = 'running';
      
      this.emit('workerStarted', worker);
      console.log(`✓ Worker ${config.id} started successfully`);
      
      return config.id;
    } catch (error) {
      worker.status = 'failed';
      worker.lastError = error instanceof Error ? error.message : String(error);
      this.emit('workerFailed', worker, error);
      console.error(`✗ Failed to start worker ${config.id}:`, error);
      throw error;
    }
  }
  
  /**
   * Stop a worker by ID
   */
  async stopWorker(workerId: string, force = false): Promise<void> {
    const worker = this.workers.get(workerId);
    if (!worker) {
      throw new Error(`Worker ${workerId} not found`);
    }
    
    console.log(`Stopping worker: ${workerId}`);
    worker.status = 'stopping';
    
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        console.log(`Force killing worker ${workerId}`);
        worker.process.kill('SIGKILL');
        reject(new Error(`Worker ${workerId} failed to stop gracefully`));
      }, force ? 1000 : 10000);
      
      worker.process.once('exit', () => {
        clearTimeout(timeout);
        worker.status = 'stopped';
        this.workers.delete(workerId);
        this.emit('workerStopped', worker);
        console.log(`✓ Worker ${workerId} stopped`);
        resolve();
      });
      
      // Send graceful shutdown signal
      if (force) {
        worker.process.kill('SIGKILL');
      } else {
        worker.process.kill('SIGTERM');
      }
    });
  }
  
  /**
   * Start multiple workers with the given configurations
   */
  async startWorkers(configs: WorkerConfig[]): Promise<string[]> {
    const results = await Promise.allSettled(
      configs.map(config => this.startWorker(config))
    );
    
    const successful: string[] = [];
    const failed: Array<{ config: WorkerConfig; error: any }> = [];
    
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        successful.push(result.value);
      } else {
        failed.push({ config: configs[index], error: result.reason });
      }
    });
    
    if (failed.length > 0) {
      console.warn(`Some workers failed to start:`, failed);
    }
    
    return successful;
  }
  
  /**
   * Stop all workers
   */
  async stopAllWorkers(force = false): Promise<void> {
    const workerIds = Array.from(this.workers.keys());
    
    if (workerIds.length === 0) {
      console.log('No workers to stop');
      return;
    }
    
    console.log(`Stopping ${workerIds.length} workers...`);
    
    const results = await Promise.allSettled(
      workerIds.map(id => this.stopWorker(id, force))
    );
    
    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length > 0) {
      console.warn(`${failed.length} workers failed to stop gracefully`);
    }
    
    console.log('All workers stopped');
  }
  
  /**
   * Get worker status information
   */
  getWorkerStatus(workerId?: string): WorkerInstance[] {
    if (workerId) {
      const worker = this.workers.get(workerId);
      return worker ? [worker] : [];
    }
    
    return Array.from(this.workers.values());
  }
  
  /**
   * Scale workers for a specific queue
   */
  async scaleWorkers(queue: string, targetCount: number, workerTemplate: Partial<WorkerConfig>): Promise<void> {
    const currentWorkers = Array.from(this.workers.values())
      .filter(w => w.config.queue === queue);
    
    const currentCount = currentWorkers.length;
    
    if (targetCount === currentCount) {
      console.log(`Queue ${queue} already has ${targetCount} workers`);
      return;
    }
    
    if (targetCount > currentCount) {
      // Scale up
      const toAdd = targetCount - currentCount;
      console.log(`Scaling up ${queue} workers: ${currentCount} → ${targetCount}`);
      
      const newConfigs = Array.from({ length: toAdd }, (_, i) => ({
        id: `${queue}-worker-${Date.now()}-${i}`,
        queue,
        ...workerTemplate
      } as WorkerConfig));
      
      await this.startWorkers(newConfigs);
    } else {
      // Scale down
      const toRemove = currentCount - targetCount;
      console.log(`Scaling down ${queue} workers: ${currentCount} → ${targetCount}`);
      
      const workersToStop = currentWorkers
        .sort((a, b) => b.startTime.getTime() - a.startTime.getTime()) // Stop newest first
        .slice(0, toRemove);
      
      await Promise.allSettled(
        workersToStop.map(w => this.stopWorker(w.id))
      );
    }
  }
  
  private async spawnWorker(config: WorkerConfig): Promise<ChildProcess> {
    let command: string;
    let args: string[];
    let cwd: string;
    
    if (config.type === 'python') {
      // Python worker
      const pythonPath = resolve(process.cwd(), 'python');
      const venvPython = join(pythonPath, '.venv/bin/python');
      const scriptPath = join(pythonPath, config.script);
      
      command = venvPython;
      args = [scriptPath, ...(config.args || [])];
      cwd = pythonPath;
    } else {
      // TypeScript worker
      const scriptPath = resolve(process.cwd(), 'packages', 'backend', 'src', config.script);
      
      command = 'node';
      args = [scriptPath, ...(config.args || [])];
      cwd = resolve(process.cwd(), 'packages', 'backend');
    }
    
    const env = {
      ...process.env,
      ...config.env,
      WORKER_ID: config.id,
      WORKER_QUEUE: config.queue,
      WORKER_CONCURRENCY: String(config.concurrency || 1)
    };
    
    console.log(`Spawning worker: ${command} ${args.join(' ')}`);
    
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: false
    });
    
    if (!child.pid) {
      throw new Error(`Failed to spawn worker process`);
    }
    
    return child;
  }
  
  private setupWorkerHandlers(worker: WorkerInstance): void {
    const { process: child, config, id } = worker;
    
    // Handle stdout
    child.stdout?.on('data', (data) => {
      const message = data.toString().trim();
      console.log(`[${id}] ${message}`);
      this.emit('workerLog', worker, message, 'stdout');
    });
    
    // Handle stderr
    child.stderr?.on('data', (data) => {
      const message = data.toString().trim();
      console.error(`[${id}] ${message}`);
      this.emit('workerLog', worker, message, 'stderr');
    });
    
    // Handle process exit
    child.on('exit', (code, signal) => {
      console.log(`Worker ${id} exited with code ${code}, signal ${signal}`);
      
      if (worker.status === 'stopping' || worker.status === 'stopped') {
        // Expected shutdown
        return;
      }
      
      // Unexpected shutdown - attempt restart
      worker.status = 'failed';
      worker.lastError = `Process exited with code ${code}, signal ${signal}`;
      this.emit('workerFailed', worker, new Error(worker.lastError));
      
      if (worker.restarts < this.maxRestarts) {
        this.scheduleRestart(worker);
      } else {
        console.error(`Worker ${id} exceeded max restarts (${this.maxRestarts})`);
        this.workers.delete(id);
        this.emit('workerGiveUp', worker);
      }
    });
    
    // Handle process errors
    child.on('error', (error) => {
      console.error(`Worker ${id} process error:`, error);
      worker.status = 'failed';
      worker.lastError = error.message;
      this.emit('workerFailed', worker, error);
    });
  }
  
  private scheduleRestart(worker: WorkerInstance): void {
    worker.restarts++;
    console.log(`Scheduling restart for worker ${worker.id} (attempt ${worker.restarts}/${this.maxRestarts})`);
    
    setTimeout(async () => {
      try {
        console.log(`Restarting worker ${worker.id}...`);
        worker.process = await this.spawnWorker(worker.config);
        this.setupWorkerHandlers(worker);
        worker.status = 'running';
        worker.startTime = new Date();
        
        this.emit('workerRestarted', worker);
        console.log(`✓ Worker ${worker.id} restarted successfully`);
      } catch (error) {
        console.error(`Failed to restart worker ${worker.id}:`, error);
        worker.status = 'failed';
        worker.lastError = error instanceof Error ? error.message : String(error);
        this.emit('workerFailed', worker, error);
        
        // Remove failed worker
        this.workers.delete(worker.id);
      }
    }, this.restartDelay);
  }
  
  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      console.log(`Received ${signal}, shutting down workers...`);
      try {
        await this.stopAllWorkers(signal === 'SIGKILL');
        process.exit(0);
      } catch (error) {
        console.error('Error during shutdown:', error);
        process.exit(1);
      }
    };
    
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  }
}

// Singleton instance
export const workerManager = new WorkerManagerService();