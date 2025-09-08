import 'dotenv/config';
import { createApp } from './api/app.js';
import { createServiceContainer } from './services/container.js';
import { appConfig, validateConfig } from './config/index.js';

async function start() {
  try {
    // Validate configuration
    validateConfig();
    
    // Create service container
    const services = await createServiceContainer();
    
    // Create and configure the app
    const app = await createApp(services);
    
    // Start the server
    const address = await app.listen({
      port: appConfig.port,
      host: appConfig.host
    });
    
    console.log(`🚀 Clippy Backend API running at ${address}`);
    console.log(`📊 Environment: ${appConfig.environment}`);
    console.log(`📂 Media directory: ${appConfig.mediaDir}`);
    console.log(`🗄️  Export directory: ${appConfig.exportDir}`);
    
    // Handle graceful shutdown
    const gracefulShutdown = async (signal: string) => {
      console.log(`\n🛑 Received ${signal}, starting graceful shutdown...`);
      
      try {
        await app.close();
        await services.cleanup();
        console.log('✅ Graceful shutdown completed');
        process.exit(0);
      } catch (error) {
        console.error('❌ Error during shutdown:', error);
        process.exit(1);
      }
    };
    
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Start the application
start();