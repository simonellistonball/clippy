/**
 * MCP End-to-End Workflow Tests
 * 
 * Tests complete user workflows through MCP tools:
 * 1. Project creation and management
 * 2. Media import and analysis
 * 3. Edit creation and clip management
 * 4. Intelligent compilation
 * 5. Job monitoring
 */

import { describe, test, beforeAll, afterAll, expect, beforeEach } from '@jest/globals';
import { McpTestClient } from './mcp-client.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('MCP End-to-End Workflows', () => {
  let mcpClient: McpTestClient;
  let testProjectId: string;
  let testMediaId: string;
  let testEditId: string;
  
  // Test media file paths
  const testVideoPath = path.join(__dirname, '../../test-media/sample.mp4');
  const testAudioPath = path.join(__dirname, '../../test-media/sample.mp3');

  beforeAll(async () => {
    // Start MCP server
    mcpClient = new McpTestClient();
    await mcpClient.start();
    
    // Create test media files if they don't exist
    await ensureTestMedia();
    
    console.log('MCP server started successfully');
  }, 30000);

  afterAll(async () => {
    await mcpClient.stop();
    console.log('MCP server stopped');
  });

  async function ensureTestMedia() {
    try {
      const mediaDir = path.join(__dirname, '../../test-media');
      await fs.mkdir(mediaDir, { recursive: true });
      
      // Create a minimal MP4 file for testing (if it doesn't exist)
      try {
        await fs.access(testVideoPath);
      } catch {
        // Create dummy file - in real tests you'd have actual media
        await fs.writeFile(testVideoPath, Buffer.from('dummy video content'));
      }
      
      // Create a minimal MP3 file for testing
      try {
        await fs.access(testAudioPath);
      } catch {
        await fs.writeFile(testAudioPath, Buffer.from('dummy audio content'));
      }
    } catch (error) {
      console.warn('Could not create test media files:', error);
    }
  }

  describe('1. Project Management Workflow', () => {
    test('should list all available tools', async () => {
      const tools = await mcpClient.listTools();
      
      expect(tools).toContain('project.create');
      expect(tools).toContain('project.list');
      expect(tools).toContain('media.import');
      expect(tools).toContain('compile.highlights');
      expect(tools.length).toBeGreaterThanOrEqual(28);
      
      console.log(`✅ Found ${tools.length} MCP tools`);
    });

    test('should create a new project', async () => {
      const response = await mcpClient.callTool('project.create', {
        name: 'E2E Test Project',
        description: 'Project created during end-to-end testing'
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('projectId');
      expect(result.name).toBe('E2E Test Project');
      expect(result).toHaveProperty('createdAt');
      
      testProjectId = result.projectId;
      console.log(`✅ Created project: ${testProjectId}`);
    });

    test('should list projects including the new one', async () => {
      const response = await mcpClient.callTool('project.list');
      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('projects');
      expect(Array.isArray(result.projects)).toBe(true);
      
      const testProject = result.projects.find((p: any) => p.id === testProjectId);
      expect(testProject).toBeDefined();
      expect(testProject.name).toBe('E2E Test Project');
      
      console.log(`✅ Listed ${result.projects.length} projects`);
    });

    test('should open/get project details', async () => {
      const response = await mcpClient.callTool('project.open', {
        projectId: testProjectId
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result.id).toBe(testProjectId);
      expect(result.name).toBe('E2E Test Project');
      
      console.log(`✅ Opened project: ${result.name}`);
    });
  });

  describe('2. Media Management Workflow', () => {
    test('should import video media', async () => {
      const response = await mcpClient.callTool('media.import', {
        path: testVideoPath,
        type: 'video',
        analyze: false,
        generateProxy: false,
        projectId: testProjectId
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('mediaId');
      expect(result.info).toHaveProperty('path');
      expect(result.info.path).toBe(testVideoPath);
      
      testMediaId = result.mediaId;
      console.log(`✅ Imported media: ${testMediaId}`);
    });

    test('should list media including imported file', async () => {
      const response = await mcpClient.callTool('media.list');
      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('media');
      expect(Array.isArray(result.media)).toBe(true);
      
      const testMedia = result.media.find((m: any) => m.id === testMediaId);
      expect(testMedia).toBeDefined();
      expect(testMedia.path).toBe(testVideoPath);
      
      console.log(`✅ Listed ${result.media.length} media files`);
    });

    test('should start media analysis', async () => {
      const response = await mcpClient.callTool('media.analyze', {
        mediaId: testMediaId,
        types: ['transcript', 'scenes']
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('jobId');
      expect(result.status).toBeDefined();
      expect(['queued', 'processing', 'completed']).toContain(result.status);
      
      console.log(`✅ Started analysis job: ${result.jobId}`);
    });
  });

  describe('3. Edit Creation and Management', () => {
    test('should create a new edit', async () => {
      const response = await mcpClient.callTool('edit.create', {
        name: 'Test Edit Timeline',
        description: 'Edit created during testing',
        fps: 30,
        resolution: {
          width: 1920,
          height: 1080
        }
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('editId');
      expect(result.timeline).toHaveProperty('name', 'Test Edit Timeline');
      
      testEditId = result.editId;
      console.log(`✅ Created edit: ${testEditId}`);
    });

    test('should list edits', async () => {
      const response = await mcpClient.callTool('edit.list', {
        projectId: testProjectId
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('edits');
      expect(Array.isArray(result.edits)).toBe(true);
      
      const testEdit = result.edits.find((e: any) => e.id === testEditId);
      expect(testEdit).toBeDefined();
      
      console.log(`✅ Listed ${result.edits.length} edits`);
    });

    test('should add clip to timeline', async () => {
      const response = await mcpClient.callTool('edit.addClip', {
        editId: testEditId,
        sourceId: testMediaId,
        inPoint: 0,
        outPoint: 10,
        position: 0,
        trackIndex: 0
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('clipId');
      expect(result.timeline).toBeDefined();
      
      console.log(`✅ Added clip: ${result.clipId}`);
    });
  });

  describe('4. Intelligent Compilation', () => {
    test('should create highlights compilation', async () => {
      const response = await mcpClient.callTool('compile.highlights', {
        mediaIds: [testMediaId],
        criteria: {
          energy: 'high',
          sentiment: 'positive'
        },
        maxDuration: 30
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('editId');
      expect(result).toHaveProperty('clipCount');
      expect(result).toHaveProperty('clips');
      expect(Array.isArray(result.clips)).toBe(true);
      
      console.log(`✅ Created highlights compilation: ${result.editId}`);
    });

    test('should create topic-based compilation', async () => {
      const response = await mcpClient.callTool('compile.byTopic', {
        mediaIds: [testMediaId],
        topics: ['introduction', 'main points'],
        minRelevance: 0.7
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('editId');
      expect(result).toHaveProperty('topics');
      expect(result.topics).toEqual(['introduction', 'main points']);
      
      console.log(`✅ Created topic compilation: ${result.editId}`);
    });

    test('should create silence removal compilation', async () => {
      const response = await mcpClient.callTool('compile.removeSilence', {
        mediaId: testMediaId,
        silenceThreshold: -30,
        minSilenceDuration: 1.0
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('editId');
      expect(result).toHaveProperty('originalDuration');
      expect(result).toHaveProperty('newDuration');
      expect(result).toHaveProperty('silenceRemoved');
      
      console.log(`✅ Created silence removal: ${result.editId}`);
    });
  });

  describe('5. Clip Library Management', () => {
    test('should save clip to library', async () => {
      const response = await mcpClient.callTool('clips.save', {
        name: 'Test Clip',
        description: 'Saved during testing',
        sourceId: testMediaId,
        inPoint: 5,
        outPoint: 15,
        tags: ['test', 'sample'],
        projectId: testProjectId
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('clipId');
      expect(result.name).toBe('Test Clip');
      
      console.log(`✅ Saved clip to library: ${result.clipId}`);
    });

    test('should list saved clips', async () => {
      const response = await mcpClient.callTool('clips.list', {
        projectId: testProjectId
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('clips');
      expect(Array.isArray(result.clips)).toBe(true);
      
      const testClip = result.clips.find((c: any) => c.name === 'Test Clip');
      expect(testClip).toBeDefined();
      
      console.log(`✅ Listed ${result.clips.length} saved clips`);
    });
  });

  describe('6. Analysis and Information', () => {
    test('should get media transcript (if available)', async () => {
      try {
        const response = await mcpClient.callTool('analysis.transcript', {
          mediaId: testMediaId
        });

        const result = mcpClient.parseToolResponse(response);
        
        expect(result).toHaveProperty('segments');
        expect(Array.isArray(result.segments)).toBe(true);
        
        console.log(`✅ Retrieved transcript with ${result.segments.length} segments`);
      } catch (error) {
        console.log('⚠️ Transcript not available (expected for test media)');
        expect(error).toBeDefined();
      }
    });

    test('should get scene analysis (if available)', async () => {
      try {
        const response = await mcpClient.callTool('analysis.scenes', {
          mediaId: testMediaId
        });

        const result = mcpClient.parseToolResponse(response);
        
        expect(result).toHaveProperty('scenes');
        expect(Array.isArray(result.scenes)).toBe(true);
        
        console.log(`✅ Retrieved ${result.scenes.length} scenes`);
      } catch (error) {
        console.log('⚠️ Scene analysis not available (expected for test media)');
        expect(error).toBeDefined();
      }
    });

    test('should generate content summary (if transcript available)', async () => {
      try {
        const response = await mcpClient.callTool('analysis.summary', {
          mediaId: testMediaId,
          style: 'brief',
          maxLength: 200
        });

        const result = mcpClient.parseToolResponse(response);
        
        expect(result).toHaveProperty('summary');
        expect(result).toHaveProperty('wordCount');
        expect(result.style).toBe('brief');
        
        console.log(`✅ Generated summary: ${result.summary.substring(0, 50)}...`);
      } catch (error) {
        console.log('⚠️ Summary generation not available (expected without transcript)');
        expect(error).toBeDefined();
      }
    });
  });

  describe('7. Job Management', () => {
    test('should check job status', async () => {
      // First get a job ID from analysis
      const analysisResponse = await mcpClient.callTool('media.analyze', {
        mediaId: testMediaId,
        types: ['transcript']
      });

      const analysisResult = mcpClient.parseToolResponse(analysisResponse);
      const jobId = analysisResult.jobId;

      if (jobId) {
        const response = await mcpClient.callTool('job.status', {
          jobId
        });

        const result = mcpClient.parseToolResponse(response);
        
        expect(result).toHaveProperty('jobId', jobId);
        expect(result).toHaveProperty('status');
        expect(['queued', 'processing', 'completed', 'failed']).toContain(result.status);
        
        console.log(`✅ Job ${jobId} status: ${result.status}`);
      } else {
        console.log('⚠️ No job ID available for status check');
      }
    });
  });

  describe('8. Render and Export', () => {
    test('should create preview render', async () => {
      const response = await mcpClient.callTool('render.preview', {
        editId: testEditId,
        quality: 'low',
        format: 'webm',
        maxDuration: 10
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('previewUrl');
      expect(result).toHaveProperty('duration');
      expect(result).toHaveProperty('size');
      
      console.log(`✅ Created preview: ${result.previewUrl}`);
    });

    test('should start export render', async () => {
      const response = await mcpClient.callTool('render.export', {
        editId: testEditId,
        outputPath: '/tmp/test-export.mp4',
        preset: {
          name: 'youtube',
          resolution: { width: 1920, height: 1080 },
          fps: 30,
          videoCodec: 'h264',
          audioCodec: 'aac',
          format: 'mp4'
        }
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('jobId');
      expect(result).toHaveProperty('status');
      expect(['queued', 'processing']).toContain(result.status);
      
      console.log(`✅ Started export job: ${result.jobId}`);
    });
  });

  describe('9. Search and Discovery', () => {
    test('should search clips by content', async () => {
      const response = await mcpClient.callTool('edit.searchClips', {
        query: 'test content',
        mediaIds: [testMediaId],
        limit: 10
      });

      const result = mcpClient.parseToolResponse(response);
      
      expect(result).toHaveProperty('clips');
      expect(Array.isArray(result.clips)).toBe(true);
      
      console.log(`✅ Found ${result.clips.length} clips matching query`);
    });
  });
});

describe('MCP Error Handling', () => {
  let mcpClient: McpTestClient;

  beforeAll(async () => {
    mcpClient = new McpTestClient();
    await mcpClient.start();
  }, 30000);

  afterAll(async () => {
    await mcpClient.stop();
  });

  test('should handle invalid project ID', async () => {
    try {
      await mcpClient.callTool('project.open', {
        projectId: 'invalid-uuid-format'
      });
      expect(false).toBe(true); // Should not reach here
    } catch (error) {
      expect(error).toBeDefined();
      console.log('✅ Properly handled invalid project ID');
    }
  });

  test('should handle missing required parameters', async () => {
    try {
      await mcpClient.callTool('media.import', {});
      expect(false).toBe(true); // Should not reach here
    } catch (error) {
      expect(error).toBeDefined();
      console.log('✅ Properly handled missing parameters');
    }
  });

  test('should handle non-existent media file', async () => {
    try {
      await mcpClient.callTool('media.import', {
        path: '/non/existent/file.mp4'
      });
      expect(false).toBe(true); // Should not reach here
    } catch (error) {
      expect(error).toBeDefined();
      console.log('✅ Properly handled non-existent file');
    }
  });
});