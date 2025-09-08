#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import { ClippyApiClient } from "./api-client.js";
import { tools } from "./tools/index.js";
import { loadConfig, validateConfig } from "./config.js";
import { logger, setLogLevel } from "./logger.js";
import { zodToJsonSchema } from "zod-to-json-schema";

/**
 * Clippy MCP Server
 * 
 * Provides MCP tools for intelligent video editing and content extraction.
 * Connects to Clippy backend API for all operations.
 */

// Load and validate configuration
const config = loadConfig();
validateConfig(config);
setLogLevel(config.logLevel);

logger.info("Starting Clippy MCP Server...");
logger.debug({ config }, "Configuration");

const server = new Server(
  {
    name: "clippy",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Initialize API client
const apiClient = new ClippyApiClient(config.apiUrl);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: zodToJsonSchema(tool.inputSchema),
    })),
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  
  logger.info(`Executing tool: ${name}`);
  logger.debug({ args }, `Tool arguments`);
  
  const tool = tools.find((t) => t.name === name);
  if (!tool) {
    logger.error(`Unknown tool requested: ${name}`);
    throw new McpError(
      ErrorCode.MethodNotFound,
      `Unknown tool: ${name}`
    );
  }

  try {
    const result = await tool.execute(args, apiClient);
    logger.info(`Tool ${name} executed successfully`);
    logger.debug({ result }, `Tool result`);
    
    return {
      content: [
        {
          type: "text",
          text: typeof result === "string" ? result : JSON.stringify(result, null, 2),
        },
      ],
    };
  } catch (error) {
    logger.error({ error }, `Tool ${name} execution failed`);
    
    if (error instanceof McpError) {
      throw error;
    }
    
    throw new McpError(
      ErrorCode.InternalError,
      `Tool execution failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

// Start the server
async function main() {
  try {
    logger.info(`Initializing MCP server with ${tools.length} tools`);
    
    const transport = new StdioServerTransport();
    await server.connect(transport);
    
    logger.info("MCP server connected and ready");
    
    // Keep the process running
    process.on('SIGINT', async () => {
      logger.info("Received SIGINT, shutting down...");
      await server.close();
      logger.info("MCP server closed");
      process.exit(0);
    });
    
    process.on('SIGTERM', async () => {
      logger.info("Received SIGTERM, shutting down...");
      await server.close();
      logger.info("MCP server closed");
      process.exit(0);
    });
    
  } catch (error) {
    logger.error({ error }, "Failed to initialize MCP server");
    throw error;
  }
}

main().catch((error) => {
  logger.error({ error }, "Failed to start MCP server");
  process.exit(1);
});