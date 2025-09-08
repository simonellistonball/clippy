/**
 * MCP Compilation Tools Test Suite
 * 
 * Tests intelligent compilation tools through actual MCP protocol
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import { McpTestClient } from '../helpers/mcp-test-client.js';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

describe('MCP Compilation Tools', () => {
  let mcpClient: McpTestClient;
  let testProjectId: string;
  let testMediaId: string;

  beforeAll(async () => {
    const mcpServerPath = join(__dirname, '../../../../mcp-server/dist/index.js');
    mcpClient = new McpTestClient(mcpServerPath);
    await mcpClient.start();

    // Create test project
    const projectResponse = await mcpClient.callTool('project.create', {
      name: 'Compilation Test Project',
      description: 'Project for testing compilation tools'
    });
    const projectResult = mcpClient.parseToolResult(projectResponse);
    testProjectId = projectResult.projectId;

    // Import test media
    const testDir = join(__dirname, '../test-media');
    await fs.mkdir(testDir, { recursive: true });
    const testMediaPath = join(testDir, 'compilation-test.mp4');
    
    // Create minimal MP4
    const mp4Header = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6D, 0x70, 0x34, 0x31,
      0x00, 0x00, 0x00, 0x00, 0x6D, 0x70, 0x34, 0x31, 0x69, 0x73, 0x6F, 0x6D
    ]);
    await fs.writeFile(testMediaPath, mp4Header);

    const mediaResponse = await mcpClient.callTool('media.import', {
      path: testMediaPath,
      type: 'video',
      analyze: false,
      projectId: testProjectId
    });
    const mediaResult = mcpClient.parseToolResult(mediaResponse);
    testMediaId = mediaResult.mediaId;
  }, 30000);

  afterAll(async () => {
    await mcpClient.stop();
  }, 10000);

  describe('compile.highlights', () => {
    test('should create highlights compilation with basic criteria', async () => {
      const response = await mcpClient.callTool('compile.highlights', {
        mediaIds: [testMediaId],
        criteria: {
          energy: 'high',
          sentiment: 'positive'
        },
        maxDuration: 30
      });

      const result = mcpClient.parseToolResult(response);

      expect(result).toHaveProperty('editId');
      expect(result).toHaveProperty('clipCount');
      expect(result).toHaveProperty('totalDuration');
      expect(result).toHaveProperty('clips');
      expect(typeof result.editId).toBe('string');
      expect(result.editId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      expect(typeof result.clipCount).toBe('number');
      expect(typeof result.totalDuration).toBe('number');
      expect(Array.isArray(result.clips)).toBe(true);
    });

    test('should handle complex criteria', async () => {
      const response = await mcpClient.callTool('compile.highlights', {
        mediaIds: [testMediaId],
        criteria: {
          energy: 'medium',
          sentiment: 'mixed',
          keywords: ['important', 'key point'],
          minClipDuration: 2,
          maxClipDuration: 10,
          speakerBalance: true
        },
        maxDuration: 60,
        transitions: 'fade'
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('editId');
      expect(result).toHaveProperty('clips');
    });

    test('should reject invalid criteria', async () => {
      await expect(
        mcpClient.callTool('compile.highlights', {
          mediaIds: [testMediaId],
          criteria: {
            energy: 'invalid-energy-level'
          }
        })
      ).rejects.toThrow();
    });

    test('should require media IDs', async () => {
      await expect(
        mcpClient.callTool('compile.highlights', {
          criteria: { energy: 'high' }
          // Missing mediaIds
        })
      ).rejects.toThrow();
    });

    test('should reject empty media IDs array', async () => {
      await expect(
        mcpClient.callTool('compile.highlights', {
          mediaIds: [],
          criteria: { energy: 'high' }
        })
      ).rejects.toThrow();
    });
  });

  describe('compile.byTopic', () => {
    test('should create topic-based compilation', async () => {
      const response = await mcpClient.callTool('compile.byTopic', {
        mediaIds: [testMediaId],
        topics: ['introduction', 'main points', 'conclusion'],
        minRelevance: 0.7,
        groupByTopic: true,
        includeContext: 2
      });

      const result = mcpClient.parseToolResult(response);

      expect(result).toHaveProperty('editId');
      expect(result).toHaveProperty('clips');
      expect(result).toHaveProperty('topics');
      expect(typeof result.editId).toBe('string');
      expect(Array.isArray(result.clips)).toBe(true);
      expect(Array.isArray(result.topics)).toBe(true);
      expect(result.topics).toEqual(['introduction', 'main points', 'conclusion']);
    });

    test('should handle single topic', async () => {
      const response = await mcpClient.callTool('compile.byTopic', {
        mediaIds: [testMediaId],
        topics: ['summary'],
        minRelevance: 0.5
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('editId');
      expect(result.topics).toEqual(['summary']);
    });

    test('should reject invalid relevance threshold', async () => {
      await expect(
        mcpClient.callTool('compile.byTopic', {
          mediaIds: [testMediaId],
          topics: ['test'],
          minRelevance: 1.5 // Invalid: > 1
        })
      ).rejects.toThrow();
    });

    test('should require topics array', async () => {
      await expect(
        mcpClient.callTool('compile.byTopic', {
          mediaIds: [testMediaId]
          // Missing topics
        })
      ).rejects.toThrow();
    });

    test('should reject empty topics array', async () => {
      await expect(
        mcpClient.callTool('compile.byTopic', {
          mediaIds: [testMediaId],
          topics: []
        })
      ).rejects.toThrow();
    });
  });

  describe('compile.removeSilence', () => {
    test('should create silence removal compilation', async () => {
      const response = await mcpClient.callTool('compile.removeSilence', {
        mediaId: testMediaId,
        silenceThreshold: -30,
        minSilenceDuration: 1.0,
        padding: 0.1
      });

      const result = mcpClient.parseToolResult(response);

      expect(result).toHaveProperty('editId');
      expect(result).toHaveProperty('originalDuration');
      expect(result).toHaveProperty('newDuration');
      expect(result).toHaveProperty('silenceRemoved');
      expect(result).toHaveProperty('clipsCreated');
      expect(typeof result.editId).toBe('string');
      expect(typeof result.originalDuration).toBe('number');
      expect(typeof result.newDuration).toBe('number');
      expect(typeof result.silenceRemoved).toBe('number');
      expect(typeof result.clipsCreated).toBe('number');
      expect(result.originalDuration).toBeGreaterThanOrEqual(0);
      expect(result.newDuration).toBeGreaterThanOrEqual(0);
      expect(result.silenceRemoved).toBeGreaterThanOrEqual(0);
    });

    test('should handle different threshold values', async () => {
      const response = await mcpClient.callTool('compile.removeSilence', {
        mediaId: testMediaId,
        silenceThreshold: -20,
        minSilenceDuration: 0.5,
        padding: 0.2
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('editId');
    });

    test('should use default values when not specified', async () => {
      const response = await mcpClient.callTool('compile.removeSilence', {
        mediaId: testMediaId
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('editId');
      expect(result).toHaveProperty('originalDuration');
    });

    test('should reject invalid media ID', async () => {
      await expect(
        mcpClient.callTool('compile.removeSilence', {
          mediaId: 'invalid-id'
        })
      ).rejects.toThrow();
    });

    test('should require media ID', async () => {
      await expect(
        mcpClient.callTool('compile.removeSilence', {})
      ).rejects.toThrow();
    });

    test('should reject invalid parameter values', async () => {
      await expect(
        mcpClient.callTool('compile.removeSilence', {
          mediaId: testMediaId,
          minSilenceDuration: -1 // Invalid: negative
        })
      ).rejects.toThrow();
    });
  });

  describe('Integration Tests', () => {
    test('should create multiple compilations from same source', async () => {
      // Create highlights compilation
      const highlightsResponse = await mcpClient.callTool('compile.highlights', {
        mediaIds: [testMediaId],
        criteria: { energy: 'high' }
      });
      const highlightsResult = mcpClient.parseToolResult(highlightsResponse);

      // Create topic compilation
      const topicResponse = await mcpClient.callTool('compile.byTopic', {
        mediaIds: [testMediaId],
        topics: ['test topic']
      });
      const topicResult = mcpClient.parseToolResult(topicResponse);

      // Create silence removal
      const silenceResponse = await mcpClient.callTool('compile.removeSilence', {
        mediaId: testMediaId
      });
      const silenceResult = mcpClient.parseToolResult(silenceResponse);

      // All should succeed and create different edits
      expect(highlightsResult.editId).not.toBe(topicResult.editId);
      expect(topicResult.editId).not.toBe(silenceResult.editId);
      expect(highlightsResult.editId).not.toBe(silenceResult.editId);
    });

    test('should handle compilation with project association', async () => {
      const response = await mcpClient.callTool('compile.highlights', {
        mediaIds: [testMediaId],
        projectId: testProjectId,
        criteria: { energy: 'medium' }
      });

      const result = mcpClient.parseToolResult(response);
      expect(result).toHaveProperty('editId');
    });
  });
});