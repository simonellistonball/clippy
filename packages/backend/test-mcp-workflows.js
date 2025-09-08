#!/usr/bin/env node

/**
 * MCP End-to-End Workflow Test Runner
 * 
 * Standalone test script that validates MCP tools through key workflows
 * Run with: node test-mcp-workflows.js
 */

import { spawn } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

class McpWorkflowTester {
  constructor() {
    this.mcpPath = join(__dirname, '../mcp-server/dist/index.js');
    this.mcpProcess = null;
    this.testResults = [];
    this.testState = {
      projectId: null,
      mediaId: null,
      editId: null
    };
  }

  async runMcpCommand(toolName, args = {}) {
    return new Promise((resolve, reject) => {
      const request = {
        method: 'tools/call',
        params: { name: toolName, arguments: args }
      };

      let responseData = '';
      const timeout = setTimeout(() => {
        reject(new Error(`Timeout calling ${toolName}`));
      }, 15000);

      const onData = (data) => {
        responseData += data.toString();
        try {
          const lines = responseData.split('\n').filter(line => line.trim());
          for (const line of lines) {
            if (line.startsWith('{') && (line.includes('"content"') || line.includes('"error"'))) {
              const response = JSON.parse(line);
              clearTimeout(timeout);
              this.mcpProcess.stdout.removeListener('data', onData);
              
              if (response.error) {
                reject(new Error(`MCP Error: ${response.error.message}`));
              } else {
                resolve(response);
              }
              return;
            }
          }
        } catch (e) {
          // Continue waiting
        }
      };

      this.mcpProcess.stdout.on('data', onData);
      this.mcpProcess.stdin.write(JSON.stringify(request) + '\n');
    });
  }

  parseResponse(response) {
    if (response.content && response.content[0]?.text) {
      try {
        return JSON.parse(response.content[0].text);
      } catch (e) {
        return response.content[0].text;
      }
    }
    return null;
  }

  async startMcpServer() {
    console.log('🚀 Starting MCP server...');
    
    return new Promise((resolve, reject) => {
      this.mcpProcess = spawn('node', [this.mcpPath], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: {
          ...process.env,
          CLIPPY_API_URL: 'http://localhost:3000/api',
          LOG_LEVEL: 'error'
        }
      });

      let initialized = false;

      this.mcpProcess.stdout.on('data', (data) => {
        const output = data.toString();
        if (output.includes('MCP server connected and ready') && !initialized) {
          initialized = true;
          console.log('✅ MCP server ready');
          resolve();
        }
      });

      this.mcpProcess.stderr.on('data', (data) => {
        if (!initialized) {
          reject(new Error(`MCP server error: ${data.toString()}`));
        }
      });

      setTimeout(() => {
        if (!initialized) {
          reject(new Error('MCP server startup timeout'));
        }
      }, 15000);
    });
  }

  async test(name, testFn) {
    try {
      console.log(`\n🧪 ${name}`);
      const result = await testFn();
      console.log(`✅ ${name} - PASSED`);
      this.testResults.push({ name, status: 'PASSED', result });
      return result;
    } catch (error) {
      console.log(`❌ ${name} - FAILED: ${error.message}`);
      this.testResults.push({ name, status: 'FAILED', error: error.message });
      return null;
    }
  }

  async runWorkflowTests() {
    try {
      await this.startMcpServer();

      // Test 1: Project Creation
      await this.test('Create test project', async () => {
        const response = await this.runMcpCommand('project.create', {
          name: 'E2E Test Project',
          description: 'Created by workflow test'
        });
        const result = this.parseResponse(response);
        this.testState.projectId = result.projectId;
        return result;
      });

      // Test 2: List Projects
      await this.test('List projects', async () => {
        const response = await this.runMcpCommand('project.list');
        const result = this.parseResponse(response);
        const found = result.projects.find(p => p.id === this.testState.projectId);
        if (!found) throw new Error('Created project not found in list');
        return result;
      });

      // Test 3: Create sample media file and import
      await this.test('Import media file', async () => {
        // Create a dummy media file for testing
        const testDir = join(__dirname, 'test-media');
        await fs.mkdir(testDir, { recursive: true });
        const testFile = join(testDir, 'test-video.mp4');
        await fs.writeFile(testFile, Buffer.from('dummy video content'));

        const response = await this.runMcpCommand('media.import', {
          path: testFile,
          type: 'video',
          analyze: false,
          projectId: this.testState.projectId
        });
        const result = this.parseResponse(response);
        this.testState.mediaId = result.mediaId;
        return result;
      });

      // Test 4: List Media
      await this.test('List media files', async () => {
        const response = await this.runMcpCommand('media.list');
        const result = this.parseResponse(response);
        const found = result.media.find(m => m.id === this.testState.mediaId);
        if (!found) throw new Error('Imported media not found in list');
        return result;
      });

      // Test 5: Create Edit
      await this.test('Create edit timeline', async () => {
        const response = await this.runMcpCommand('edit.create', {
          name: 'Test Timeline',
          description: 'Created by workflow test',
          fps: 30,
          resolution: { width: 1920, height: 1080 }
        });
        const result = this.parseResponse(response);
        this.testState.editId = result.editId;
        return result;
      });

      // Test 6: Add Clip to Timeline
      await this.test('Add clip to timeline', async () => {
        const response = await this.runMcpCommand('edit.addClip', {
          editId: this.testState.editId,
          sourceId: this.testState.mediaId,
          inPoint: 0,
          outPoint: 10,
          position: 0,
          trackIndex: 0
        });
        return this.parseResponse(response);
      });

      // Test 7: Create Highlights Compilation
      await this.test('Create highlights compilation', async () => {
        const response = await this.runMcpCommand('compile.highlights', {
          mediaIds: [this.testState.mediaId],
          criteria: { energy: 'high' },
          maxDuration: 30
        });
        return this.parseResponse(response);
      });

      // Test 8: Topic-based Compilation
      await this.test('Create topic compilation', async () => {
        const response = await this.runMcpCommand('compile.byTopic', {
          mediaIds: [this.testState.mediaId],
          topics: ['test', 'sample'],
          minRelevance: 0.5
        });
        return this.parseResponse(response);
      });

      // Test 9: Silence Removal
      await this.test('Create silence removal edit', async () => {
        const response = await this.runMcpCommand('compile.removeSilence', {
          mediaId: this.testState.mediaId,
          silenceThreshold: -30
        });
        return this.parseResponse(response);
      });

      // Test 10: Save Clip to Library
      await this.test('Save clip to library', async () => {
        const response = await this.runMcpCommand('clips.save', {
          name: 'Test Saved Clip',
          sourceId: this.testState.mediaId,
          inPoint: 5,
          outPoint: 15,
          projectId: this.testState.projectId
        });
        return this.parseResponse(response);
      });

      // Test 11: List Saved Clips
      await this.test('List saved clips', async () => {
        const response = await this.runMcpCommand('clips.list', {
          projectId: this.testState.projectId
        });
        return this.parseResponse(response);
      });

      // Test 12: Media Analysis
      await this.test('Start media analysis', async () => {
        const response = await this.runMcpCommand('media.analyze', {
          mediaId: this.testState.mediaId,
          types: ['transcript']
        });
        return this.parseResponse(response);
      });

      // Test 13: Render Preview
      await this.test('Create render preview', async () => {
        const response = await this.runMcpCommand('render.preview', {
          editId: this.testState.editId,
          quality: 'low',
          format: 'webm'
        });
        return this.parseResponse(response);
      });

      // Test 14: Search Clips
      await this.test('Search clips', async () => {
        const response = await this.runMcpCommand('edit.searchClips', {
          query: 'test',
          mediaIds: [this.testState.mediaId],
          limit: 5
        });
        return this.parseResponse(response);
      });

      // Test 15: Export Render
      await this.test('Start export render', async () => {
        const response = await this.runMcpCommand('render.export', {
          editId: this.testState.editId,
          outputPath: '/tmp/test-output.mp4',
          preset: {
            name: 'youtube',
            resolution: { width: 1280, height: 720 },
            fps: 30,
            format: 'mp4'
          }
        });
        return this.parseResponse(response);
      });

    } catch (error) {
      console.error('❌ Test execution failed:', error.message);
    }
  }

  async cleanup() {
    if (this.mcpProcess) {
      this.mcpProcess.kill();
      console.log('\n🛑 MCP server stopped');
    }
  }

  printSummary() {
    const passed = this.testResults.filter(t => t.status === 'PASSED').length;
    const failed = this.testResults.filter(t => t.status === 'FAILED').length;
    
    console.log('\n' + '='.repeat(60));
    console.log('📊 TEST SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total Tests: ${this.testResults.length}`);
    console.log(`✅ Passed: ${passed}`);
    console.log(`❌ Failed: ${failed}`);
    
    if (failed > 0) {
      console.log('\n🚨 FAILED TESTS:');
      this.testResults
        .filter(t => t.status === 'FAILED')
        .forEach(t => console.log(`  - ${t.name}: ${t.error}`));
    }
    
    console.log('\n🎯 KEY WORKFLOWS TESTED:');
    console.log('  ✓ Project creation and management');
    console.log('  ✓ Media import and listing'); 
    console.log('  ✓ Edit timeline creation and clip management');
    console.log('  ✓ Intelligent compilation (highlights, topics, silence removal)');
    console.log('  ✓ Clip library management');
    console.log('  ✓ Media analysis initiation');
    console.log('  ✓ Render preview and export');
    console.log('  ✓ Content search and discovery');
    
    if (passed === this.testResults.length) {
      console.log('\n🎉 ALL TESTS PASSED! MCP workflows are working correctly.');
    } else {
      console.log(`\n⚠️  ${failed} tests failed. Check the errors above.`);
    }
  }
}

// Main execution
async function main() {
  console.log('🎬 Clippy MCP End-to-End Workflow Tests');
  console.log('==========================================');
  
  const tester = new McpWorkflowTester();
  
  try {
    await tester.runWorkflowTests();
  } finally {
    await tester.cleanup();
    tester.printSummary();
  }
  
  // Exit with appropriate code
  const failedTests = tester.testResults.filter(t => t.status === 'FAILED').length;
  process.exit(failedTests > 0 ? 1 : 0);
}

// Handle process termination
process.on('SIGINT', async () => {
  console.log('\n\n🛑 Test interrupted by user');
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

main().catch(error => {
  console.error('❌ Test execution failed:', error);
  process.exit(1);
});