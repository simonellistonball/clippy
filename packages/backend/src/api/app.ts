import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import multipart from '@fastify/multipart';
import {
  ZodTypeProvider,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { appConfig } from '../config/index.js';
import { setupRoutes } from './routes/index.js';
import { setupWebSocket } from './websocket.js';
import { errorHandler } from './middleware/error-handler.js';
import type { ServiceContainer } from '../services/container.js';

export async function createApp(services: ServiceContainer): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: appConfig.logLevel,
      ...(appConfig.environment === 'development' && {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
          },
        },
      }),
    },
  }).withTypeProvider<ZodTypeProvider>();

  // Set validation and serialization compilers
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Register plugins
  await app.register(cors, {
    origin: appConfig.environment === 'development' ? true : appConfig.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });

  await app.register(websocket);

  await app.register(multipart, {
    limits: {
      fileSize: 10 * 1024 * 1024 * 1024, // 10GB max file size
      files: 10,
    },
  });

  // Add services to request context using getter/setter interface for Fastify v5
  app.decorateRequest('services', {
    getter() {
      return services;
    }
  });

  // Health check endpoint
  app.get('/health', async () => {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      environment: appConfig.environment,
    };
  });

  // API routes
  await app.register(setupRoutes, { prefix: '/api' });

  // WebSocket setup
  await setupWebSocket(app, services);

  // Error handling
  app.setErrorHandler(errorHandler);

  return app;
}

export const buildApp = createApp;

// Extend Fastify types
declare module 'fastify' {
  interface FastifyRequest {
    services: ServiceContainer;
  }
}
