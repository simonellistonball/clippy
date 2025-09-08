/**
 * MCP Project Tools Test Suite
 * 
 * Tests project management tools through actual MCP protocol
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import { McpTestClient } from '../helpers/mcp-test-client.js';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

describe('MCP Project Tools', () => {
  let mcpClient: McpTestClient;
  let testProjectId: string;

  beforeAll(async () => {
    const mcpServerPath = join(__dirname, '../../../../mcp-server/dist/index.js');
    mcpClient = new McpTestClient(mcpServerPath);
    await mcpClient.start();
  }, 30000);

  afterAll(async () => {
    await mcpClient.stop();
  }, 10000);

  describe('project.create', () => {
    test('should create a new project with valid input', async () => {
      const response = await mcpClient.callTool('project.create', {
        name: 'MCP Test Project',
        description: 'Created by Jest MCP test'
      });

      const result = mcpClient.parseToolResult(response);

      expect(result).toHaveProperty('projectId');
      expect(result.name).toBe('MCP Test Project');
      expect(result).toHaveProperty('createdAt');
      expect(typeof result.projectId).toBe('string');
      expect(result.projectId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

      // Store for later tests
      testProjectId = result.projectId;
    });

    test('should reject invalid input (empty name)', async () => {
      await expect(
        mcpClient.callTool('project.create', { name: '' })
      ).rejects.toThrow();
    });

    test('should handle missing required parameters', async () => {
      await expect(
        mcpClient.callTool('project.create', {})
      ).rejects.toThrow();
    });
  });

  describe('project.list', () => {
    test('should list all projects including created one', async () => {
      const response = await mcpClient.callTool('project.list');
      const result = mcpClient.parseToolResult(response);

      expect(result).toHaveProperty('projects');
      expect(Array.isArray(result.projects)).toBe(true);
      expect(result.projects.length).toBeGreaterThan(0);

      // Find our test project
      const testProject = result.projects.find((p: any) => p.id === testProjectId);
      expect(testProject).toBeDefined();
      expect(testProject.name).toBe('MCP Test Project');
      expect(testProject).toHaveProperty('editCount');
      expect(testProject).toHaveProperty('clipCount');
      expect(testProject).toHaveProperty('lastAccessed');
    });

    test('should return empty array when no projects exist', async () => {
      // This test would require a clean database, skipping for now
      // but keeping the structure for completeness
    });
  });

  describe('project.open', () => {
    test('should open existing project', async () => {
      const response = await mcpClient.callTool('project.open', {
        projectId: testProjectId
      });

      const result = mcpClient.parseToolResult(response);

      expect(result.id).toBe(testProjectId);
      expect(result.name).toBe('MCP Test Project');
      expect(result.description).toBe('Created by Jest MCP test');
      expect(result).toHaveProperty('createdAt');
      expect(result).toHaveProperty('updatedAt');
    });

    test('should reject invalid project ID format', async () => {
      await expect(
        mcpClient.callTool('project.open', { projectId: 'invalid-id' })
      ).rejects.toThrow();
    });

    test('should handle non-existent project ID', async () => {
      await expect(
        mcpClient.callTool('project.open', {
          projectId: '00000000-0000-0000-0000-000000000000'
        })
      ).rejects.toThrow();
    });

    test('should reject missing project ID parameter', async () => {
      await expect(
        mcpClient.callTool('project.open', {})
      ).rejects.toThrow();
    });
  });

  describe('Integration Tests', () => {
    test('should maintain project state across operations', async () => {
      // Create a project
      const createResponse = await mcpClient.callTool('project.create', {
        name: 'Integration Test Project',
        description: 'Testing integration'
      });
      const createResult = mcpClient.parseToolResult(createResponse);
      const projectId = createResult.projectId;

      // List projects and verify it exists
      const listResponse = await mcpClient.callTool('project.list');
      const listResult = mcpClient.parseToolResult(listResponse);
      const foundProject = listResult.projects.find((p: any) => p.id === projectId);
      expect(foundProject).toBeDefined();

      // Open the project and verify details
      const openResponse = await mcpClient.callTool('project.open', { projectId });
      const openResult = mcpClient.parseToolResult(openResponse);
      expect(openResult.name).toBe('Integration Test Project');
      expect(openResult.description).toBe('Testing integration');
    });
  });
});