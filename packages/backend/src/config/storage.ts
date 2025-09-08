export interface StorageConfig {
  provider: 'local' | 's3' | 'azure' | 'gcs';
  local: {
    basePath: string;
  };
  s3: {
    bucket: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    endpoint?: string;
  };
  azure: {
    accountName: string;
    accountKey: string;
    containerName: string;
  };
  gcs: {
    projectId: string;
    keyFilename: string;
    bucket: string;
  };
}

export const storageConfig: StorageConfig = {
  provider: (process.env.STORAGE_PROVIDER as StorageConfig['provider']) || 'local',
  local: {
    basePath: process.env.STORAGE_PATH || './storage'
  },
  s3: {
    bucket: process.env.S3_BUCKET || '',
    region: process.env.S3_REGION || 'us-east-1',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    endpoint: process.env.S3_ENDPOINT
  },
  azure: {
    accountName: process.env.AZURE_STORAGE_ACCOUNT || '',
    accountKey: process.env.AZURE_STORAGE_KEY || '',
    containerName: process.env.AZURE_CONTAINER || 'clippy'
  },
  gcs: {
    projectId: process.env.GCS_PROJECT_ID || '',
    keyFilename: process.env.GCS_KEY_FILE || '',
    bucket: process.env.GCS_BUCKET || ''
  }
};