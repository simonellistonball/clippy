#!/usr/bin/env node

import { program } from 'commander';
import { workerManager, WorkerConfig } from '../services/worker-manager.service.js';
import { createRedisClient } from '../config/redis.js';

program
  .name('worker-cli')
  .description('Manage Clippy workers')
  .version('1.0.0');

// Start workers command
program
  .command('start')
  .description('Start workers')
  .option('-c, --config <config>', 'Worker configuration (JSON)', '[]')
  .option('--python-speakers <count>', 'Number of Python speaker analysis workers', '0')
  .option('--ts-transcription <count>', 'Number of TypeScript transcription workers', '0')
  .option('--ts-audio <count>', 'Number of TypeScript audio extraction workers', '0')
  .option('--redis-host <host>', 'Redis host', 'localhost')
  .option('--redis-port <port>', 'Redis port', '6379')
  .action(async (options) => {
    try {
      const configs: WorkerConfig[] = [];
      
      // Parse custom config if provided
      if (options.config !== '[]') {
        const customConfigs = JSON.parse(options.config);
        configs.push(...customConfigs);
      }
      
      // Add Python speaker analysis workers
      const pythonSpeakerCount = parseInt(options.pythonSpeakers);
      for (let i = 0; i < pythonSpeakerCount; i++) {
        configs.push({
          id: `python-speaker-${i + 1}`,
          type: 'python',
          script: 'workers/speaker_analysis_worker.py',
          queue: 'clippy-speaker-analysis',
          concurrency: 1,
          args: [
            '--redis-host', options.redisHost,
            '--redis-port', options.redisPort
          ],
          env: {
            PYTHONPATH: '.',
            REDIS_HOST: options.redisHost,
            REDIS_PORT: options.redisPort
          }
        });
      }
      
      // Add TypeScript transcription workers
      const tsTranscriptionCount = parseInt(options.tsTranscription);
      for (let i = 0; i < tsTranscriptionCount; i++) {
        configs.push({
          id: `ts-transcription-${i + 1}`,
          type: 'typescript',
          script: 'workers/transcription-worker.js',
          queue: 'clippy-transcription',
          concurrency: 1,
          env: {
            REDIS_HOST: options.redisHost,
            REDIS_PORT: options.redisPort,
            WORKER_CONCURRENCY: '1'
          }
        });
      }
      
      // Add TypeScript audio extraction workers
      const tsAudioCount = parseInt(options.tsAudio);
      for (let i = 0; i < tsAudioCount; i++) {
        configs.push({
          id: `ts-audio-${i + 1}`,
          type: 'typescript',
          script: 'workers/audio-extraction-worker.js',
          queue: 'clippy-audio-extraction',
          concurrency: 2, // Audio extraction can handle more concurrency
          env: {
            REDIS_HOST: options.redisHost,
            REDIS_PORT: options.redisPort,
            WORKER_CONCURRENCY: '2'
          }
        });
      }
      
      if (configs.length === 0) {
        console.log('No workers specified. Use --help for options.');
        return;
      }
      
      console.log(`Starting ${configs.length} workers...`);
      console.log('Worker configuration:');
      configs.forEach(config => {
        console.log(`  - ${config.id}: ${config.type} (${config.queue})`);
      });
      
      const started = await workerManager.startWorkers(configs);
      
      console.log(`\n✓ Started ${started.length} workers successfully`);
      
      // Keep process alive
      console.log('\nPress Ctrl+C to stop all workers...');
      
      // Setup status monitoring
      setInterval(() => {
        const workers = workerManager.getWorkerStatus();
        const running = workers.filter(w => w.status === 'running').length;
        const failed = workers.filter(w => w.status === 'failed').length;
        
        console.log(`[${new Date().toISOString()}] Workers: ${running} running, ${failed} failed`);
      }, 30000); // Status every 30 seconds
      
    } catch (error) {
      console.error('Failed to start workers:', error);
      process.exit(1);
    }
  });

// Status command
program
  .command('status')
  .description('Show worker status')
  .option('-w, --worker <id>', 'Show specific worker status')
  .action(async (options) => {
    try {
      const workers = workerManager.getWorkerStatus(options.worker);
      
      if (workers.length === 0) {
        console.log('No workers found');
        return;
      }
      
      console.log('\nWorker Status:');
      console.log('==============');
      
      workers.forEach(worker => {
        const uptime = Date.now() - worker.startTime.getTime();
        const uptimeStr = `${Math.floor(uptime / 1000)}s`;
        
        console.log(`\n${worker.id}:`);
        console.log(`  Type: ${worker.config.type}`);
        console.log(`  Queue: ${worker.config.queue}`);
        console.log(`  Status: ${worker.status}`);
        console.log(`  Uptime: ${uptimeStr}`);
        console.log(`  Restarts: ${worker.restarts}`);
        if (worker.lastError) {
          console.log(`  Last Error: ${worker.lastError}`);
        }
      });
      
    } catch (error) {
      console.error('Failed to get status:', error);
      process.exit(1);
    }
  });

// Stop command
program
  .command('stop')
  .description('Stop workers')
  .option('-w, --worker <id>', 'Stop specific worker')
  .option('-f, --force', 'Force stop (SIGKILL)')
  .action(async (options) => {
    try {
      if (options.worker) {
        console.log(`Stopping worker ${options.worker}...`);
        await workerManager.stopWorker(options.worker, options.force);
        console.log('✓ Worker stopped');
      } else {
        console.log('Stopping all workers...');
        await workerManager.stopAllWorkers(options.force);
        console.log('✓ All workers stopped');
      }
      
      process.exit(0);
    } catch (error) {
      console.error('Failed to stop workers:', error);
      process.exit(1);
    }
  });

// Scale command
program
  .command('scale')
  .description('Scale workers for a queue')
  .requiredOption('-q, --queue <queue>', 'Queue name')
  .requiredOption('-c, --count <count>', 'Target worker count')
  .requiredOption('-t, --type <type>', 'Worker type (python|typescript)')
  .option('-s, --script <script>', 'Worker script path')
  .action(async (options) => {
    try {
      const count = parseInt(options.count);
      
      if (isNaN(count) || count < 0) {
        console.error('Count must be a non-negative number');
        process.exit(1);
      }
      
      const workerTemplate = {
        type: options.type as 'python' | 'typescript',
        script: options.script || getDefaultScript(options.queue, options.type),
        queue: options.queue,
        concurrency: 1
      };
      
      console.log(`Scaling ${options.queue} to ${count} ${options.type} workers...`);
      
      await workerManager.scaleWorkers(options.queue, count, workerTemplate);
      
      console.log('✓ Scaling completed');
      
    } catch (error) {
      console.error('Failed to scale workers:', error);
      process.exit(1);
    }
  });

// Queue stats command
program
  .command('queues')
  .description('Show queue statistics')
  .action(async () => {
    try {
      const redis = createRedisClient();
      
      const queues = [
        'clippy-speaker-analysis',
        'clippy-transcription', 
        'clippy-audio-extraction',
        'clippy-media-analysis'
      ];
      
      console.log('\nQueue Statistics:');
      console.log('=================');
      
      for (const queueName of queues) {
        const waiting = await redis.llen(`bull:${queueName}:wait`);
        const active = await redis.llen(`bull:${queueName}:active`);
        const completed = await redis.llen(`bull:${queueName}:completed`);
        const failed = await redis.llen(`bull:${queueName}:failed`);
        
        console.log(`\n${queueName}:`);
        console.log(`  Waiting: ${waiting}`);
        console.log(`  Active: ${active}`);
        console.log(`  Completed: ${completed}`);
        console.log(`  Failed: ${failed}`);
      }
      
      await redis.quit();
      
    } catch (error) {
      console.error('Failed to get queue stats:', error);
      process.exit(1);
    }
  });

function getDefaultScript(queue: string, type: string): string {
  if (type === 'python') {
    switch (queue) {
      case 'clippy-speaker-analysis':
        return 'workers/speaker_analysis_worker.py';
      default:
        throw new Error(`No default Python script for queue: ${queue}`);
    }
  } else {
    switch (queue) {
      case 'clippy-transcription':
        return 'workers/transcription-worker.js';
      case 'clippy-audio-extraction':
        return 'workers/audio-extraction-worker.js';
      default:
        throw new Error(`No default TypeScript script for queue: ${queue}`);
    }
  }
}

// Parse command line
program.parse();

export { program };