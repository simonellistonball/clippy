import { logger } from './dist/logger.js';

// Test different log levels
logger.info('Starting logger test...');
logger.debug('Debug message with data:', { test: 'data', number: 42 });
logger.warn('Warning message');
logger.error('Error message with error object:', new Error('Test error'));

logger.setLevel('debug');
logger.info('Set level to debug');
logger.debug('This debug message should now be visible');

logger.setLevel('warn');
logger.info('Set level to warn - this info message should be hidden');
logger.warn('This warning should be visible');