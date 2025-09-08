/**
 * MCP Test Client
 * Helper for testing MCP tools end-to-end
 */

import { spawn, ChildProcess } from 'child_process';
import { join } from 'path';

export interface McpResponse {
  content?: Array<{
    type: string;
    text: string;
  }>;
  error?: {
    code: number;
    message: string;
  };
}

export class McpTestClient {
  private mcpProcess: ChildProcess | null = null;
  private mcpPath: string;

  constructor() {
    // Path to the built MCP server
    this.mcpPath = join(__dirname, '../../../mcp-server/dist/index.js');
  }

  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.mcpProcess = spawn('node', [this.mcpPath], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: {
          ...process.env,
          CLIPPY_API_URL: 'http://localhost:3000/api',
          LOG_LEVEL: 'error' // Reduce noise in tests
        }
      });

      let initialized = false;

      this.mcpProcess.stdout?.on('data', (data) => {
        const output = data.toString();
        if (output.includes('MCP server connected and ready') && !initialized) {
          initialized = true;
          resolve();
        }
      });

      this.mcpProcess.stderr?.on('data', (data) => {
        if (!initialized) {
          reject(new Error(`MCP server failed to start: ${data.toString()}`));
        }
      });

      this.mcpProcess.on('error', (error) => {
        if (!initialized) {
          reject(error);
        }
      });

      // Timeout after 10 seconds
      setTimeout(() => {
        if (!initialized) {
          reject(new Error('MCP server startup timeout'));
        }
      }, 10000);
    });
  }

  async callTool(toolName: string, args: any = {}): Promise<McpResponse> {
    if (!this.mcpProcess) {
      throw new Error('MCP server not started');
    }

    return new Promise((resolve, reject) => {
      const request = {
        method: 'tools/call',
        params: {
          name: toolName,
          arguments: args
        }
      };

      let responseData = '';
      let errorData = '';

      const timeout = setTimeout(() => {
        reject(new Error(`Tool call timeout: ${toolName}`));
      }, 30000);

      const onData = (data: Buffer) => {
        const chunk = data.toString();
        responseData += chunk;
        
        // Try to parse response (MCP returns JSON)
        try {
          const lines = responseData.split('\n').filter(line => line.trim());
          for (const line of lines) {
            if (line.startsWith('{') && line.includes('"content"')) {
              const response = JSON.parse(line);
              clearTimeout(timeout);
              this.mcpProcess?.stdout?.removeListener('data', onData);
              this.mcpProcess?.stderr?.removeListener('data', onError);
              resolve(response);
              return;
            }
          }
        } catch (e) {
          // Continue waiting for complete response
        }
      };

      const onError = (data: Buffer) => {
        errorData += data.toString();
      };

      this.mcpProcess.stdout?.on('data', onData);
      this.mcpProcess.stderr?.on('data', onError);

      // Send the request
      this.mcpProcess.stdin?.write(JSON.stringify(request) + '\n');
    });
  }

  async listTools(): Promise<string[]> {
    if (!this.mcpProcess) {
      throw new Error('MCP server not started');
    }

    return new Promise((resolve, reject) => {
      const request = {
        method: 'tools/list',
        params: {}
      };

      let responseData = '';
      
      const timeout = setTimeout(() => {
        reject(new Error('List tools timeout'));
      }, 10000);

      const onData = (data: Buffer) => {
        const chunk = data.toString();
        responseData += chunk;
        
        try {
          const lines = responseData.split('\n').filter(line => line.trim());
          for (const line of lines) {
            if (line.startsWith('{') && line.includes('"tools"')) {
              const response = JSON.parse(line);
              clearTimeout(timeout);
              this.mcpProcess?.stdout?.removeListener('data', onData);
              resolve(response.tools.map((t: any) => t.name));
              return;
            }
          }
        } catch (e) {
          // Continue waiting
        }
      };

      this.mcpProcess.stdout?.on('data', onData);
      this.mcpProcess.stdin?.write(JSON.stringify(request) + '\n');
    });
  }

  async stop(): Promise<void> {
    if (this.mcpProcess) {
      this.mcpProcess.kill();
      this.mcpProcess = null;
    }
  }

  parseToolResponse(response: McpResponse): any {
    if (response.error) {
      throw new Error(`Tool error: ${response.error.message}`);
    }
    
    if (response.content && response.content[0]?.text) {
      try {
        return JSON.parse(response.content[0].text);
      } catch (e) {
        return response.content[0].text;
      }
    }
    
    return null;
  }
}