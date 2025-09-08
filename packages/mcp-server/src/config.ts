/**
 * Configuration for Clippy MCP Server
 */

export interface Config {
  apiUrl: string;
  apiToken?: string;
  timeout: number;
  debug: boolean;
  logLevel: 'error' | 'warn' | 'info' | 'debug';
}

/**
 * Load configuration from environment variables
 */
export function loadConfig(): Config {
  return {
    apiUrl: process.env.CLIPPY_API_URL || 'http://localhost:3000',
    apiToken: process.env.CLIPPY_API_TOKEN,
    timeout: parseInt(process.env.CLIPPY_API_TIMEOUT || '30000', 10),
    debug: process.env.DEBUG === 'true',
    logLevel: (process.env.LOG_LEVEL as Config['logLevel']) || 'info',
  };
}

/**
 * Validate configuration
 */
export function validateConfig(config: Config): void {
  if (!config.apiUrl) {
    throw new Error('CLIPPY_API_URL is required');
  }

  if (!config.apiUrl.startsWith('http://') && !config.apiUrl.startsWith('https://')) {
    throw new Error('CLIPPY_API_URL must start with http:// or https://');
  }

  if (config.timeout < 1000) {
    throw new Error('CLIPPY_API_TIMEOUT must be at least 1000ms');
  }
}

/**
 * Default configuration
 */
export const defaultConfig: Config = {
  apiUrl: 'http://localhost:3000',
  timeout: 30000,
  debug: false,
  logLevel: 'info',
};