import pino from 'pino';

export type LogLevel = 'error' | 'warn' | 'info' | 'debug';

export const logger = pino({
  level: 'info',
  transport: {
    target: 'pino-pretty',
    options: {
      destination: 2, // stderr
      colorize: true,
      translateTime: 'HH:MM:ss Z',
      ignore: 'pid,hostname',
      messageFormat: '[MCP] {msg}'
    }
  }
});

export function setLogLevel(level: LogLevel) {
  logger.level = level;
}