/**
 * MCP Media Tools Test Suite
 * 
 * Tests media management tools through actual MCP protocol
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { McpTestClient } from '../helpers/mcp-test-client.js';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

describe('MCP Media Tools', () => {
  let mcpClient: McpTestClient;
  let testProjectId: string;
  let testMediaId: string;
  let testMediaPath: string;

  beforeAll(async () => {
    const mcpServerPath = join(__dirname, '../../../../mcp-server/dist/index.js');
    mcpClient = new McpTestClient(mcpServerPath);
    await mcpClient.start();

    // Create a test project for media operations
    const projectResponse = await mcpClient.callTool('project.create', {
      name: 'Media Test Project',
      description: 'Project for testing media tools'
    });
    const projectResult = mcpClient.parseToolResult(projectResponse);
    testProjectId = projectResult.projectId;

    // Create a test media file (we'll use an existing one if available)
    const testDir = join(__dirname, '../test-media');
    await fs.mkdir(testDir, { recursive: true });
    testMediaPath = join(testDir, 'test-video.mp4');
    
    // Create a small valid MP4 file for testing (minimal header)
    // This is a minimal MP4 that should pass basic validation
    const mp4Header = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6D, 0x70, 0x34, 0x31,
      0x00, 0x00, 0x00, 0x00, 0x6D, 0x70, 0x34, 0x31, 0x69, 0x73, 0x6F, 0x6D
    ]);
    await fs.writeFile(testMediaPath, mp4Header);
  }, 30000);

  afterAll(async () => {
    // Clean up test media file
    try {
      await fs.unlink(testMediaPath);
    } catch (e) {
      // Ignore cleanup errors
    }
    
    await mcpClient.stop();
  }, 10000);

  describe('media.import', () => {
    test('should import video file successfully', async () => {
      const response = await mcpClient.callTool('media.import', {
        path: testMediaPath,
        type: 'video',
        analyze: false,
        generateProxy: false,
        projectId: testProjectId
      });

      const result = mcpClient.parseToolResult(response);

      expect(result).toHaveProperty('mediaId');
      expect(result).toHaveProperty('info');
      expect(result.info).toHaveProperty('id');
      expect(result.info).toHaveProperty('path');
      expect(result.info).toHaveProperty('hash');
      expect(result.info).toHaveProperty('metadata');
      expect(typeof result.mediaId).toBe('string');
      expect(result.mediaId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

      // Store for later tests
      testMediaId = result.mediaId;
    });

    test('should handle different media types', async () => {
      const audioResponse = await mcpClient.callTool('media.import', {
        path: testMediaPath,
        type: 'audio',
        analyze: false,
        generateProxy: false,
        projectId: testProjectId
      });

      const result = mcpClient.parseToolResult(audioResponse);
      expect(result).toHaveProperty('mediaId');
    });

    test('should reject invalid file path', async () => {
      await expect(
        mcpClient.callTool('media.import', {
          path: '/non/existent/file.mp4',
          type: 'video'
        })
      ).rejects.toThrow();
    });

    test('should reject invalid media type', async () => {
      await expect(
        mcpClient.callTool('media.import', {
          path: testMediaPath,
          type: 'invalid-type'
        })
      ).rejects.toThrow();
    });

    test('should handle missing required path parameter', async () => {
      await expect(
        mcpClient.callTool('media.import', {
          type: 'video'
        })
      ).rejects.toThrow();
    });
  });

  describe('media.list', () => {
    test('should list imported media files', async () => {
      const response = await mcpClient.callTool('media.list');
      const result = mcpClient.parseToolResult(response);

      expect(result).toHaveProperty('media');
      expect(Array.isArray(result.media)).toBe(true);
      
      if (testMediaId) {
        const testMedia = result.media.find((m: any) => m.id === testMediaId);
        expect(testMedia).toBeDefined();
        expect(testMedia).toHaveProperty('path');
        expect(testMedia).toHaveProperty('metadata');
        expect(testMedia).toHaveProperty('analysisStatus');
      }
    });

    test('should handle filter parameters', async () => {
      const response = await mcpClient.callTool('media.list', {
        filter: {
          format: 'mp4',
          hasTranscript: false
        }
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('media');
      expect(Array.isArray(result.media)).toBe(true);
    });
  });

  describe('media.analyze', () => {
    test('should start media analysis', async () => {
      if (!testMediaId) {
        // Skip if we don't have a test media ID
        return;
      }

      const response = await mcpClient.callTool('media.analyze', {
        mediaId: testMediaId,
        types: ['transcript', 'scenes']
      });

      const result = mcpClient.parseToolResult(response);

      expect(result).toHaveProperty('jobId');
      expect(result).toHaveProperty('status');
      expect(result).toHaveProperty('progress');
      expect(result).toHaveProperty('results');
      expect(['queued', 'processing', 'completed', 'failed']).toContain(result.status);
      expect(typeof result.progress).toBe('number');
      expect(result.progress).toBeGreaterThanOrEqual(0);
      expect(result.progress).toBeLessThanOrEqual(100);
    });

    test('should reject invalid media ID', async () => {
      await expect(
        mcpClient.callTool('media.analyze', {
          mediaId: 'invalid-id',
          types: ['transcript']
        })
      ).rejects.toThrow();
    });

    test('should reject invalid analysis types', async () => {
      if (!testMediaId) return;

      await expect(
        mcpClient.callTool('media.analyze', {
          mediaId: testMediaId,
          types: ['invalid-type']
        })
      ).rejects.toThrow();
    });

    test('should handle missing required parameters', async () => {
      await expect(
        mcpClient.callTool('media.analyze', {
          mediaId: testMediaId
          // Missing types parameter
        })
      ).rejects.toThrow();
    });
  });

  describe('media.delete', () => {
    test('should delete media file', async () => {
      // Import a media file to delete
      const importResponse = await mcpClient.callTool('media.import', {
        path: testMediaPath,
        type: 'video',
        analyze: false,
        projectId: testProjectId
      });
      const importResult = mcpClient.parseToolResult(importResponse);
      const mediaIdToDelete = importResult.mediaId;

      const response = await mcpClient.callTool('media.delete', {
        mediaId: mediaIdToDelete,
        deleteProxy: true
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('success', true);
      expect(result).toHaveProperty('message');
    });

    test('should reject invalid media ID for deletion', async () => {
      await expect(
        mcpClient.callTool('media.delete', {
          mediaId: '00000000-0000-0000-0000-000000000000'
        })
      ).rejects.toThrow();
    });
  });

  describe('Integration Tests', () => {
    test('should handle complete media workflow', async () => {
      // Import media
      const importResponse = await mcpClient.callTool('media.import', {
        path: testMediaPath,
        type: 'video',
        analyze: false,
        projectId: testProjectId
      });
      const importResult = mcpClient.parseToolResult(importResponse);
      const mediaId = importResult.mediaId;

      // List media and verify it exists
      const listResponse = await mcpClient.callTool('media.list');
      const listResult = mcpClient.parseToolResult(listResponse);
      const foundMedia = listResult.media.find((m: any) => m.id === mediaId);
      expect(foundMedia).toBeDefined();

      // Start analysis
      const analysisResponse = await mcpClient.callTool('media.analyze', {
        mediaId,
        types: ['transcript']
      });
      const analysisResult = mcpClient.parseToolResult(analysisResponse);
      expect(analysisResult).toHaveProperty('jobId');

      // Clean up - delete media
      const deleteResponse = await mcpClient.callTool('media.delete', {
        mediaId,
        deleteProxy: true
      });
      const deleteResult = mcpClient.parseToolResult(deleteResponse);
      expect(deleteResult.success).toBe(true);
    });
  });
});