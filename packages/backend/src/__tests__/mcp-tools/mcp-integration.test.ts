/**
 * MCP Integration Test Suite
 * 
 * Tests complete workflows through actual MCP protocol
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import { McpTestClient } from '../helpers/mcp-test-client.js';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

describe('MCP Integration Tests', () => {
  let mcpClient: McpTestClient;

  beforeAll(async () => {
    const mcpServerPath = join(__dirname, '../../../../mcp-server/dist/index.js');
    mcpClient = new McpTestClient(mcpServerPath);
    await mcpClient.start();
  }, 30000);

  afterAll(async () => {
    await mcpClient.stop();
  }, 10000);

  describe('MCP Server Initialization', () => {
    test('should list all available tools', async () => {
      const response = await mcpClient.listTools();

      expect(response).toHaveProperty('tools');
      expect(Array.isArray(response.tools)).toBe(true);
      expect(response.tools.length).toBeGreaterThanOrEqual(28);

      // Verify key tool categories are present
      const toolNames = response.tools.map(tool => tool.name);
      
      // Project tools
      expect(toolNames).toContain('project.create');
      expect(toolNames).toContain('project.list');
      expect(toolNames).toContain('project.open');

      // Media tools
      expect(toolNames).toContain('media.import');
      expect(toolNames).toContain('media.list');
      expect(toolNames).toContain('media.analyze');
      expect(toolNames).toContain('media.delete');

      // Edit tools
      expect(toolNames).toContain('edit.create');
      expect(toolNames).toContain('edit.list');
      expect(toolNames).toContain('edit.addClip');

      // Compilation tools
      expect(toolNames).toContain('compile.highlights');
      expect(toolNames).toContain('compile.byTopic');
      expect(toolNames).toContain('compile.removeSilence');

      // Analysis tools
      expect(toolNames).toContain('analysis.transcript');
      expect(toolNames).toContain('analysis.scenes');
      expect(toolNames).toContain('analysis.summary');

      // Render tools
      expect(toolNames).toContain('render.preview');
      expect(toolNames).toContain('render.export');

      // Job tools
      expect(toolNames).toContain('job.status');
      expect(toolNames).toContain('job.cancel');
    });

    test('should provide proper tool schemas', async () => {
      const response = await mcpClient.listTools();
      
      // Check that each tool has required properties
      for (const tool of response.tools) {
        expect(tool).toHaveProperty('name');
        expect(tool).toHaveProperty('description');
        expect(tool).toHaveProperty('inputSchema');
        expect(typeof tool.name).toBe('string');
        expect(typeof tool.description).toBe('string');
        expect(typeof tool.inputSchema).toBe('object');
      }
    });
  });

  describe('Complete Video Editing Workflow', () => {
    let projectId: string;
    let mediaId: string;
    let editId: string;
    let compilationId: string;

    test('1. Create project for video editing workflow', async () => {
      const response = await mcpClient.callTool('project.create', {
        name: 'Integration Test Workflow',
        description: 'End-to-end workflow test project'
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('projectId');
      projectId = result.projectId;
    });

    test('2. Import media file for editing', async () => {
      // Create test media file
      const testDir = join(__dirname, '../test-media');
      await fs.mkdir(testDir, { recursive: true });
      const testMediaPath = join(testDir, 'workflow-test.mp4');
      
      const mp4Header = Buffer.from([
        0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6D, 0x70, 0x34, 0x31,
        0x00, 0x00, 0x00, 0x00, 0x6D, 0x70, 0x34, 0x31, 0x69, 0x73, 0x6F, 0x6D
      ]);
      await fs.writeFile(testMediaPath, mp4Header);

      const response = await mcpClient.callTool('media.import', {
        path: testMediaPath,
        type: 'video',
        analyze: false,
        generateProxy: false,
        projectId
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('mediaId');
      mediaId = result.mediaId;
    });

    test('3. Create edit timeline', async () => {
      const response = await mcpClient.callTool('edit.create', {
        name: 'Integration Test Timeline',
        description: 'Timeline for workflow testing',
        fps: 30,
        resolution: { width: 1920, height: 1080 }
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('editId');
      expect(result.timeline).toHaveProperty('name', 'Integration Test Timeline');
      editId = result.editId;
    });

    test('4. Add clips to timeline', async () => {
      const response = await mcpClient.callTool('edit.addClip', {
        editId,
        sourceId: mediaId,
        inPoint: 0,
        outPoint: 10,
        position: 0,
        trackIndex: 0
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('clipId');
      expect(result.timeline).toBeDefined();
    });

    test('5. Create intelligent compilation', async () => {
      const response = await mcpClient.callTool('compile.highlights', {
        mediaIds: [mediaId],
        projectId,
        criteria: {
          energy: 'high',
          sentiment: 'positive'
        },
        maxDuration: 30
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('editId');
      compilationId = result.editId;
    });

    test('6. Start media analysis', async () => {
      const response = await mcpClient.callTool('media.analyze', {
        mediaId,
        types: ['transcript', 'scenes']
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('jobId');
      expect(result).toHaveProperty('status');
    });

    test('7. Save clip to library', async () => {
      const response = await mcpClient.callTool('clips.save', {
        name: 'Integration Test Clip',
        description: 'Clip saved during workflow test',
        sourceId: mediaId,
        inPoint: 2,
        outPoint: 8,
        tags: ['test', 'workflow'],
        projectId
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('clipId');
    });

    test('8. Create render preview', async () => {
      const response = await mcpClient.callTool('render.preview', {
        editId,
        quality: 'low',
        format: 'webm',
        maxDuration: 10
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('previewUrl');
      expect(result).toHaveProperty('duration');
    });

    test('9. Search for content', async () => {
      const response = await mcpClient.callTool('edit.searchClips', {
        query: 'test content',
        mediaIds: [mediaId],
        limit: 5
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('clips');
      expect(Array.isArray(result.clips)).toBe(true);
    });

    test('10. Verify project contains all assets', async () => {
      // List projects and verify our project exists
      const projectResponse = await mcpClient.callTool('project.list');
      const projectResult = mcpClient.parseToolResult(projectResponse);
      const project = projectResult.projects.find((p: any) => p.id === projectId);
      expect(project).toBeDefined();

      // List edits and verify they exist
      const editResponse = await mcpClient.callTool('edit.list', { projectId });
      const editResult = mcpClient.parseToolResult(editResponse);
      expect(editResult.edits.length).toBeGreaterThanOrEqual(2); // Original edit + compilation

      // List saved clips
      const clipResponse = await mcpClient.callTool('clips.list', { projectId });
      const clipResult = mcpClient.parseToolResult(clipResponse);
      expect(clipResult.clips.length).toBeGreaterThan(0);
    });
  });

  describe('Error Handling and Edge Cases', () => {
    test('should handle invalid tool names gracefully', async () => {
      await expect(
        mcpClient.callTool('nonexistent.tool', {})
      ).rejects.toThrow();
    });

    test('should validate tool parameters', async () => {
      await expect(
        mcpClient.callTool('project.create', { name: '' })
      ).rejects.toThrow();
    });

    test('should handle concurrent tool calls', async () => {
      const promises = [
        mcpClient.callTool('project.list'),
        mcpClient.callTool('media.list'),
        mcpClient.callTool('edit.list', {})
      ];

      const results = await Promise.all(promises);
      expect(results).toHaveLength(3);
      
      results.forEach(response => {
        const result = mcpClient.parseToolResult(response);
        expect(result).toBeDefined();
      });
    });
  });

  describe('Performance and Reliability', () => {
    test('should handle multiple sequential tool calls', async () => {
      const startTime = Date.now();
      
      for (let i = 0; i < 5; i++) {
        const response = await mcpClient.callTool('project.list');
        const result = mcpClient.parseToolResult(response);
        expect(result).toHaveProperty('projects');
      }
      
      const endTime = Date.now();
      const totalTime = endTime - startTime;
      
      // Should complete 5 calls within reasonable time (adjust as needed)
      expect(totalTime).toBeLessThan(10000); // 10 seconds
    });

    test('should maintain tool state across calls', async () => {
      // Create a project
      const createResponse = await mcpClient.callTool('project.create', {
        name: 'State Test Project',
        description: 'Testing state persistence'
      });
      const createResult = mcpClient.parseToolResult(createResponse);
      const projectId = createResult.projectId;

      // Verify it exists in listing
      const listResponse = await mcpClient.callTool('project.list');
      const listResult = mcpClient.parseToolResult(listResponse);
      const foundProject = listResult.projects.find((p: any) => p.id === projectId);
      expect(foundProject).toBeDefined();
      expect(foundProject.name).toBe('State Test Project');

      // Open it and verify details persist
      const openResponse = await mcpClient.callTool('project.open', { projectId });
      const openResult = mcpClient.parseToolResult(openResponse);
      expect(openResult.name).toBe('State Test Project');
      expect(openResult.description).toBe('Testing state persistence');
    });
  });
});