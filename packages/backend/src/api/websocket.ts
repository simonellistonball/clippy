import type { FastifyInstance } from 'fastify';
import type { ServiceContainer } from '../services/container.js';

export async function setupWebSocket(app: FastifyInstance, services: ServiceContainer) {
  app.get('/ws', { websocket: true }, (connection, request) => {
    const socket = connection.socket || connection;
    const subscriptions = new Set<string>();

    if (!socket || typeof socket.on !== 'function') {
      app.log.error('WebSocket connection invalid:', { connection, socket });
      return;
    }

    socket.on('message', (message) => {
      try {
        const data = JSON.parse(message.toString());
        
        switch (data.type) {
          case 'subscribe':
            subscriptions.add(data.topic);
            socket.send(JSON.stringify({
              type: 'subscribed',
              topic: data.topic,
              timestamp: new Date().toISOString()
            }));
            break;
            
          case 'unsubscribe':
            subscriptions.delete(data.topic);
            socket.send(JSON.stringify({
              type: 'unsubscribed',
              topic: data.topic,
              timestamp: new Date().toISOString()
            }));
            break;
            
          default:
            socket.send(JSON.stringify({
              type: 'error',
              message: 'Unknown message type',
              timestamp: new Date().toISOString()
            }));
        }
      } catch (error) {
        socket.send(JSON.stringify({
          type: 'error',
          message: 'Invalid JSON',
          timestamp: new Date().toISOString()
        }));
      }
    });

    // Listen for service events
    const handleUpdate = (event: any) => {
      if (subscriptions.has('updates') || subscriptions.has(`updates:${event.entity}`)) {
        socket.send(JSON.stringify({
          type: 'update',
          ...event
        }));
      }
    };

    const handleProgress = (event: any) => {
      if (subscriptions.has('progress') || subscriptions.has(`progress:${event.jobId}`)) {
        socket.send(JSON.stringify({
          type: 'progress',
          ...event
        }));
      }
    };

    const handleError = (event: any) => {
      if (subscriptions.has('errors')) {
        socket.send(JSON.stringify({
          type: 'error',
          ...event
        }));
      }
    };

    // Subscribe to service events
    services.events.on('update', handleUpdate);
    services.events.on('progress', handleProgress);
    services.events.on('error', handleError);

    socket.on('close', () => {
      services.events.off('update', handleUpdate);
      services.events.off('progress', handleProgress);
      services.events.off('error', handleError);
    });

    // Send welcome message
    socket.send(JSON.stringify({
      type: 'connected',
      timestamp: new Date().toISOString()
    }));
  });

  app.log.info('WebSocket endpoint registered at /ws');
}