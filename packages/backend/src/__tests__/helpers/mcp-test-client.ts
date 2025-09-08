/**
 * MCP Protocol Test Client
 * 
 * Proper MCP client implementation for testing MCP tools
 * Uses the actual MCP protocol to communicate with the server
 */

import { spawn, ChildProcess } from 'child_process';
import { join } from 'path';
import { EventEmitter } from 'events';

export interface McpToolCall {
  method: 'tools/call';
  params: {
    name: string;
    arguments: Record<string, any>;
  };
}

export interface McpToolResponse {
  content?: Array<{
    type: 'text' | 'image' | 'resource';
    text?: string;
    data?: string;
    mimeType?: string;
  }>;
  isError?: boolean;
}

export interface McpListToolsResponse {
  tools: Array<{
    name: string;
    description: string;
    inputSchema: any;
  }>;
}

export class McpTestClient extends EventEmitter {
  private mcpProcess: ChildProcess | null = null;
  private requestId = 0;
  private pendingRequests = new Map<number, {
    resolve: (value: any) => void;
    reject: (error: Error) => void;
    timeout: NodeJS.Timeout;
  }>();
  private responseBuffer = '';

  constructor(private mcpServerPath: string) {
    super();
  }

  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      console.log(`Starting MCP server at path: ${this.mcpServerPath}`);
      this.mcpProcess = spawn('node', [this.mcpServerPath], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: {
          ...process.env,
          CLIPPY_API_URL: 'http://127.0.0.1:3000',
          LOG_LEVEL: 'info'
        }
      });

      let serverReady = false;

      this.mcpProcess.stdout?.on('data', (data) => {
        const output = data.toString();
        this.handleOutput(output);
        
        if (output.includes('MCP server connected and ready') && !serverReady) {
          serverReady = true;
          resolve();
        }
      });

      this.mcpProcess.stderr?.on('data', (data) => {
        const output = data.toString();
        console.log(`MCP stderr: ${output}`); // Debug logging
        
        // Check stderr for ready message too, in case logs go there
        if (output.includes('MCP server connected and ready') && !serverReady) {
          serverReady = true;
          resolve();
          return;
        }
        
        // Only treat ERROR level logs as actual errors, ignore INFO logs
        if (output.includes('[ERROR]') || output.includes('Error:') || output.includes('failed to start')) {
          this.emit('error', new Error(`MCP server error: ${output}`));
          if (!serverReady) {
            reject(new Error(`MCP server failed to start: ${output}`));
          }
        }
      });

      this.mcpProcess.on('error', (error) => {
        this.emit('error', error);
        if (!serverReady) {
          reject(error);
        }
      });

      this.mcpProcess.on('exit', (code, signal) => {
        this.emit('exit', code, signal);
        this.cleanup();
      });

      // Timeout after 15 seconds
      setTimeout(() => {
        if (!serverReady) {
          reject(new Error('MCP server startup timeout'));
        }
      }, 15000);
    });
  }

  private handleOutput(data: string): void {
    this.responseBuffer += data;
    
    // Process complete JSON messages
    const lines = this.responseBuffer.split('\n');
    this.responseBuffer = lines.pop() || ''; // Keep incomplete line in buffer
    
    for (const line of lines) {
      if (line.trim()) {
        try {
          const response = JSON.parse(line);
          this.handleResponse(response);
        } catch (e) {
          // Ignore malformed JSON (could be log output)
        }
      }
    }
  }

  private handleResponse(response: any): void {
    if (response.id !== undefined) {
      const pending = this.pendingRequests.get(response.id);
      if (pending) {
        clearTimeout(pending.timeout);
        this.pendingRequests.delete(response.id);
        
        if (response.error) {
          pending.reject(new Error(response.error.message || 'MCP error'));
        } else {
          pending.resolve(response.result || response);
        }
      }
    }
  }

  private sendRequest(request: any): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.mcpProcess?.stdin) {
        reject(new Error('MCP server not started'));
        return;
      }

      const id = ++this.requestId;
      const mcpRequest = {
        jsonrpc: '2.0',
        id,
        ...request
      };

      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Request timeout: ${request.method}`));
      }, 30000);

      this.pendingRequests.set(id, { resolve, reject, timeout });

      try {
        this.mcpProcess.stdin.write(JSON.stringify(mcpRequest) + '\n');
      } catch (error) {
        clearTimeout(timeout);
        this.pendingRequests.delete(id);
        reject(error);
      }
    });
  }

  async listTools(): Promise<McpListToolsResponse> {
    const response = await this.sendRequest({
      method: 'tools/list',
      params: {}
    });
    return response;
  }

  async callTool(name: string, args: Record<string, any> = {}): Promise<McpToolResponse> {
    const response = await this.sendRequest({
      method: 'tools/call',
      params: {
        name,
        arguments: args
      }
    });
    return response;
  }

  parseToolResult(response: McpToolResponse): any {
    if (response.isError) {
      throw new Error('Tool execution failed');
    }

    if (response.content && response.content[0]?.text) {
      try {
        return JSON.parse(response.content[0].text);
      } catch (e) {
        return response.content[0].text;
      }
    }

    return response;
  }

  async stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.mcpProcess) {
        this.mcpProcess.on('exit', () => {
          resolve();
        });
        
        this.mcpProcess.kill();
        
        // Force kill after 5 seconds
        setTimeout(() => {
          if (this.mcpProcess) {
            this.mcpProcess.kill('SIGKILL');
          }
          resolve();
        }, 5000);
      } else {
        resolve();
      }
    });
  }

  private cleanup(): void {
    // Clear all pending requests
    for (const [id, pending] of this.pendingRequests) {
      clearTimeout(pending.timeout);
      pending.reject(new Error('MCP server stopped'));
    }
    this.pendingRequests.clear();
    this.mcpProcess = null;
  }

  isRunning(): boolean {
    return this.mcpProcess !== null && !this.mcpProcess.killed;
  }
}