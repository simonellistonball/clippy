export interface QueueConfig {
  provider: 'database' | 'redis';
  redis: {
    host: string;
    port: number;
    password?: string;
    db: number;
  };
  workers: {
    [key: string]: {
      min: number;
      max: number;
      timeout?: number;
    };
  };
  concurrency: {
    global: number;
    perType: Record<string, number>;
  };
  retries: {
    max: number;
    backoff: number[];
  };
}

export const queueConfig: QueueConfig = {
  provider: (process.env.QUEUE_PROVIDER as 'database' | 'redis') || 'database',
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD,
    db: parseInt(process.env.REDIS_DB || '0')
  },
  workers: {
    transcription: {
      min: parseInt(process.env.TRANSCRIPTION_WORKERS_MIN || '1'),
      max: parseInt(process.env.TRANSCRIPTION_WORKERS_MAX || '4'),
      timeout: parseInt(process.env.TRANSCRIPTION_TIMEOUT || '3600000') // 1 hour
    },
    analysis: {
      min: parseInt(process.env.ANALYSIS_WORKERS_MIN || '1'),
      max: parseInt(process.env.ANALYSIS_WORKERS_MAX || '3'),
      timeout: parseInt(process.env.ANALYSIS_TIMEOUT || '1800000') // 30 minutes
    },
    render: {
      min: parseInt(process.env.RENDER_WORKERS_MIN || '0'),
      max: parseInt(process.env.RENDER_WORKERS_MAX || '2'),
      timeout: parseInt(process.env.RENDER_TIMEOUT || '7200000') // 2 hours
    },
    proxy: {
      min: parseInt(process.env.PROXY_WORKERS_MIN || '1'),
      max: parseInt(process.env.PROXY_WORKERS_MAX || '3'),
      timeout: parseInt(process.env.PROXY_TIMEOUT || '1800000') // 30 minutes
    },
    import: {
      min: parseInt(process.env.IMPORT_WORKERS_MIN || '1'),
      max: parseInt(process.env.IMPORT_WORKERS_MAX || '2'),
      timeout: parseInt(process.env.IMPORT_TIMEOUT || '300000') // 5 minutes
    }
  },
  concurrency: {
    global: parseInt(process.env.MAX_CONCURRENT_JOBS || '10'),
    perType: {
      transcription: parseInt(process.env.MAX_TRANSCRIPTION_CONCURRENT || '4'),
      analysis: parseInt(process.env.MAX_ANALYSIS_CONCURRENT || '3'),
      render: parseInt(process.env.MAX_RENDER_CONCURRENT || '2'),
      proxy: parseInt(process.env.MAX_PROXY_CONCURRENT || '3'),
      import: parseInt(process.env.MAX_IMPORT_CONCURRENT || '2')
    }
  },
  retries: {
    max: parseInt(process.env.MAX_JOB_RETRIES || '3'),
    backoff: [1000, 5000, 15000, 60000] // Exponential backoff in ms
  }
};