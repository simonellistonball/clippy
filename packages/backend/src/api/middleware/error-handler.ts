import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ValidationError, NotFoundError, ConflictError, UnauthorizedError, ForbiddenError } from '../../services/base.service.js';

export async function errorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply
) {
  const { log } = request;

  // Log error details
  log.error({
    error: {
      message: error.message,
      stack: error.stack,
      name: error.name
    },
    request: {
      method: request.method,
      url: request.url,
      headers: request.headers,
      body: request.body
    }
  }, 'API Error');

  // Handle known error types
  if (error instanceof ValidationError) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        details: error.details
      }
    });
  }

  if (error instanceof NotFoundError) {
    return reply.status(404).send({
      error: {
        code: 'NOT_FOUND',
        message: error.message
      }
    });
  }

  if (error instanceof ConflictError) {
    return reply.status(409).send({
      error: {
        code: 'CONFLICT',
        message: error.message
      }
    });
  }

  if (error instanceof UnauthorizedError) {
    return reply.status(401).send({
      error: {
        code: 'UNAUTHORIZED',
        message: error.message
      }
    });
  }

  if (error instanceof ForbiddenError) {
    return reply.status(403).send({
      error: {
        code: 'FORBIDDEN',
        message: error.message
      }
    });
  }

  // Handle Fastify validation errors
  if (error.validation) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: error.validation
      }
    });
  }

  // Handle Prisma errors
  if (error.code === 'P2002') {
    return reply.status(409).send({
      error: {
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
        message: 'A record with this data already exists'
      }
    });
  }

  if (error.code === 'P2025') {
    return reply.status(404).send({
      error: {
        code: 'NOT_FOUND',
        message: 'Record not found'
      }
    });
  }

  // Handle file upload errors
  if (error.code === 'FST_FILES_LIMIT' || error.code === 'FST_INVALID_MULTIPART_CONTENT_LENGTH') {
    return reply.status(413).send({
      error: {
        code: 'FILE_TOO_LARGE',
        message: 'File size exceeds the maximum allowed limit'
      }
    });
  }

  // Default internal server error
  return reply.status(500).send({
    error: {
      code: 'INTERNAL_ERROR',
      message: process.env.NODE_ENV === 'production' 
        ? 'An internal server error occurred'
        : error.message
    }
  });
}