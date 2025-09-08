import { databaseConfig } from './database.js';
import { storageConfig } from './storage.js';
import { queueConfig } from './queue.js';

export interface AppConfig {
  port: number;
  host: string;
  corsOrigins: string[];
  jwtSecret: string;
  environment: 'development' | 'production' | 'test';
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  tempDir: string;
  mediaDir: string;
  exportDir: string;
  ffmpegPath?: string;
  whisperPath?: string;
}

export const appConfig: AppConfig = {
  port: parseInt(process.env.PORT || '3000'),
  host: process.env.HOST || 'localhost',
  corsOrigins: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : [
    'http://localhost:5173',  // Vite dev server
    'http://localhost:8080',  // Alternative frontend port
    'http://localhost:3001',  // Next.js dev port
  ],
  jwtSecret: process.env.JWT_SECRET || 'your-secret-key-change-in-production',
  environment: (process.env.NODE_ENV as AppConfig['environment']) || 'development',
  logLevel: (process.env.LOG_LEVEL as AppConfig['logLevel']) || 'info',
  tempDir: process.env.TEMP_DIR || './temp',
  mediaDir: process.env.MEDIA_DIR || './media',
  exportDir: process.env.EXPORT_DIR || './exports',
  ffmpegPath: process.env.FFMPEG_PATH,
  whisperPath: process.env.WHISPER_PATH
};

// Re-export all config modules
export { databaseConfig } from './database.js';
export { storageConfig } from './storage.js';
export { queueConfig } from './queue.js';

// Validate configuration on startup
export function validateConfig(): void {
  const errors: string[] = [];

  // Database validation
  if (!process.env.DATABASE_URL) {
    errors.push('DATABASE_URL environment variable is required');
  }

  // Storage validation
  if (storageConfig.provider === 's3') {
    if (!storageConfig.s3.bucket) errors.push('S3_BUCKET is required for S3 storage');
    if (!storageConfig.s3.accessKeyId) errors.push('AWS_ACCESS_KEY_ID is required for S3 storage');
    if (!storageConfig.s3.secretAccessKey) errors.push('AWS_SECRET_ACCESS_KEY is required for S3 storage');
  }

  if (storageConfig.provider === 'azure') {
    if (!storageConfig.azure.accountName) errors.push('AZURE_STORAGE_ACCOUNT is required for Azure storage');
    if (!storageConfig.azure.accountKey) errors.push('AZURE_STORAGE_KEY is required for Azure storage');
  }

  if (storageConfig.provider === 'gcs') {
    if (!storageConfig.gcs.projectId) errors.push('GCS_PROJECT_ID is required for GCS storage');
    if (!storageConfig.gcs.keyFilename) errors.push('GCS_KEY_FILE is required for GCS storage');
    if (!storageConfig.gcs.bucket) errors.push('GCS_BUCKET is required for GCS storage');
  }

  // Environment-specific validation
  if (appConfig.environment === 'production') {
    if (appConfig.jwtSecret === 'your-secret-key-change-in-production') {
      errors.push('JWT_SECRET must be changed in production');
    }
  }

  if (errors.length > 0) {
    console.error('Configuration validation failed:');
    errors.forEach(error => console.error(`  - ${error}`));
    process.exit(1);
  }
}