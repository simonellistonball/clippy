import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { 
  TestContext, 
  createTestApp, 
  cleanupTestApp, 
  clearDatabase, 
  createMockProject,
  createMockProjectUpdate
} from '../helpers.js';

describe('Projects API Routes', () => {
  let testContext: TestContext;

  beforeAll(async () => {
    testContext = await createTestApp();
  });

  afterAll(async () => {
    await cleanupTestApp();
  });

  beforeEach(async () => {
    await clearDatabase(testContext.prisma);
  });

  describe('GET /api/projects', () => {
    it('should return empty list when no projects exist', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/projects'
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        items: [],
        total: 0,
        page: 1,
        pages: 0,
        hasNext: false,
        hasPrev: false
      });
    });

    it('should return paginated list of projects', async () => {
      // Create test projects
      const project1 = await testContext.prisma.project.create({
        data: createMockProject({ name: 'Project 1' })
      });
      const project2 = await testContext.prisma.project.create({
        data: createMockProject({ name: 'Project 2' })
      });

      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/projects'
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        items: expect.arrayContaining([
          expect.objectContaining({
            id: project1.id,
            name: 'Project 1'
          }),
          expect.objectContaining({
            id: project2.id,
            name: 'Project 2'
          })
        ]),
        total: 2,
        page: 1,
        pages: 1,
        hasNext: false,
        hasPrev: false
      });
    });

    it('should handle pagination correctly', async () => {
      // Create multiple test projects
      for (let i = 1; i <= 25; i++) {
        await testContext.prisma.project.create({
          data: createMockProject({ name: `Project ${i}` })
        });
      }

      // Test first page
      const response1 = await testContext.app.inject({
        method: 'GET',
        url: '/api/projects'
      });

      expect(response1.statusCode).toBe(200);
      const body1 = JSON.parse(response1.body);
      expect(body1.items).toHaveLength(20);
      expect(body1.total).toBe(25);
      expect(body1.page).toBe(1);
      expect(body1.pages).toBe(2);
      expect(body1.hasNext).toBe(true);
      expect(body1.hasPrev).toBe(false);

      // Test second page with custom limit
      const response2 = await testContext.app.inject({
        method: 'GET',
        url: '/api/projects?page=2&limit=10'
      });

      expect(response2.statusCode).toBe(200);
      const body2 = JSON.parse(response2.body);
      expect(body2.items).toHaveLength(10);
      expect(body2.page).toBe(2);
      expect(body2.hasNext).toBe(true);
      expect(body2.hasPrev).toBe(true);
    });
  });

  describe('GET /api/projects/:id', () => {
    it('should return project with statistics', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/projects/${project.id}`
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        id: project.id,
        name: project.name,
        description: project.description,
        settings: project.settings,
        stats: {
          totalMedia: 0,
          totalDuration: 0,
          totalEdits: 0,
          totalClips: 0,
          storageUsed: 0
        }
      });
    });

    it('should return 404 for non-existent project', async () => {
      const fakeId = '123e4567-e89b-12d3-a456-426614174000';
      
      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/projects/${fakeId}`
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return 400 for invalid UUID', async () => {
      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/projects/invalid-uuid'
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return project with correct statistics', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      // Create related data for statistics
      const media1 = await testContext.prisma.mediaFile.create({
        data: {
          projectId: project.id,
          path: '/test/media1.mp4',
          hash: 'hash1',
          type: 'VIDEO',
          metadata: { duration: 120, size: 1000 }
        }
      });

      const media2 = await testContext.prisma.mediaFile.create({
        data: {
          projectId: project.id,
          path: '/test/media2.mp4',
          hash: 'hash2', 
          type: 'VIDEO',
          metadata: { duration: 180, size: 2000 }
        }
      });

      const edit = await testContext.prisma.edit.create({
        data: {
          projectId: project.id,
          name: 'Test Edit',
          timeline: {},
          fps: 30,
          resolution: { width: 1920, height: 1080 }
        }
      });

      const clip = await testContext.prisma.savedClip.create({
        data: {
          projectId: project.id,
          name: 'Test Clip',
          sourceId: media1.id,
          sourceType: 'VIDEO',
          duration: 60
        }
      });

      const response = await testContext.app.inject({
        method: 'GET',
        url: `/api/projects/${project.id}`
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.stats).toMatchObject({
        totalMedia: 2,
        totalDuration: 300, // 120 + 180
        totalEdits: 1,
        totalClips: 1,
        storageUsed: 3000 // 1000 + 2000
      });
    });
  });

  describe('POST /api/projects', () => {
    it('should create a new project with valid data', async () => {
      const projectData = createMockProject();

      const response = await testContext.app.inject({
        method: 'POST',
        url: '/api/projects',
        payload: projectData
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        id: expect.any(String),
        name: projectData.name,
        description: projectData.description,
        settings: projectData.settings,
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      });

      // Verify project was created in database
      const dbProject = await testContext.prisma.project.findUnique({
        where: { id: body.id }
      });
      expect(dbProject).toBeTruthy();
      expect(dbProject?.name).toBe(projectData.name);
    });

    it('should create project with minimal data', async () => {
      const projectData = { name: 'Minimal Project' };

      const response = await testContext.app.inject({
        method: 'POST',
        url: '/api/projects',
        payload: projectData
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        id: expect.any(String),
        name: 'Minimal Project',
        description: null,
        settings: {}
      });
    });

    it('should return 400 for invalid data', async () => {
      const invalidData = { name: '' }; // Empty name should fail validation

      const response = await testContext.app.inject({
        method: 'POST',
        url: '/api/projects',
        payload: invalidData
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for missing required fields', async () => {
      const response = await testContext.app.inject({
        method: 'POST',
        url: '/api/projects',
        payload: {}
      });

      expect(response.statusCode).toBe(400);
    });

    it('should handle project with custom settings', async () => {
      const projectData = createMockProject({
        settings: {
          defaultFps: 60,
          exportFormat: 'MP4',
          customProperty: 'test'
        }
      });

      const response = await testContext.app.inject({
        method: 'POST',
        url: '/api/projects',
        payload: projectData
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.settings).toMatchObject(projectData.settings);
    });
  });

  describe('PATCH /api/projects/:id', () => {
    it('should update existing project', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const updateData = createMockProjectUpdate();

      const response = await testContext.app.inject({
        method: 'PATCH',
        url: `/api/projects/${project.id}`,
        payload: updateData
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        id: project.id,
        name: updateData.name,
        description: updateData.description
      });

      // Verify update in database
      const dbProject = await testContext.prisma.project.findUnique({
        where: { id: project.id }
      });
      expect(dbProject?.name).toBe(updateData.name);
    });

    it('should update partial project data', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject({ name: 'Original Name' })
      });

      const updateData = { name: 'New Name Only' };

      const response = await testContext.app.inject({
        method: 'PATCH',
        url: `/api/projects/${project.id}`,
        payload: updateData
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.name).toBe('New Name Only');
      expect(body.description).toBe(project.description); // Should remain unchanged
    });

    it('should return 404 for non-existent project', async () => {
      const fakeId = '123e4567-e89b-12d3-a456-426614174000';
      const updateData = createMockProjectUpdate();

      const response = await testContext.app.inject({
        method: 'PATCH',
        url: `/api/projects/${fakeId}`,
        payload: updateData
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return 400 for invalid UUID', async () => {
      const updateData = createMockProjectUpdate();

      const response = await testContext.app.inject({
        method: 'PATCH',
        url: '/api/projects/invalid-uuid',
        payload: updateData
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for invalid update data', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const invalidData = { name: '' }; // Empty name should fail validation

      const response = await testContext.app.inject({
        method: 'PATCH',
        url: `/api/projects/${project.id}`,
        payload: invalidData
      });

      expect(response.statusCode).toBe(400);
    });

    it('should update project settings', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject({
          settings: { oldSetting: 'value' }
        })
      });

      const updateData = {
        settings: { 
          oldSetting: 'updated',
          newSetting: 'added'
        }
      };

      const response = await testContext.app.inject({
        method: 'PATCH',
        url: `/api/projects/${project.id}`,
        payload: updateData
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.settings).toMatchObject(updateData.settings);
    });
  });

  describe('DELETE /api/projects/:id', () => {
    it('should delete existing project', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      const response = await testContext.app.inject({
        method: 'DELETE',
        url: `/api/projects/${project.id}`
      });

      expect(response.statusCode).toBe(204);
      expect(response.body).toBe('');

      // Verify project was deleted from database
      const dbProject = await testContext.prisma.project.findUnique({
        where: { id: project.id }
      });
      expect(dbProject).toBeNull();
    });

    it('should return 404 for non-existent project', async () => {
      const fakeId = '123e4567-e89b-12d3-a456-426614174000';

      const response = await testContext.app.inject({
        method: 'DELETE',
        url: `/api/projects/${fakeId}`
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return 400 for invalid UUID', async () => {
      const response = await testContext.app.inject({
        method: 'DELETE',
        url: '/api/projects/invalid-uuid'
      });

      expect(response.statusCode).toBe(400);
    });

    it('should delete project and cascade to related data', async () => {
      const project = await testContext.prisma.project.create({
        data: createMockProject()
      });

      // Create related data
      const media = await testContext.prisma.mediaFile.create({
        data: {
          projectId: project.id,
          path: '/test/media.mp4',
          hash: 'hash',
          type: 'VIDEO',
          metadata: {}
        }
      });

      const edit = await testContext.prisma.edit.create({
        data: {
          projectId: project.id,
          name: 'Test Edit',
          timeline: {},
          fps: 30,
          resolution: { width: 1920, height: 1080 }
        }
      });

      const response = await testContext.app.inject({
        method: 'DELETE',
        url: `/api/projects/${project.id}`
      });

      expect(response.statusCode).toBe(204);

      // Verify all related data was deleted due to cascade
      const dbMedia = await testContext.prisma.mediaFile.findUnique({
        where: { id: media.id }
      });
      const dbEdit = await testContext.prisma.edit.findUnique({
        where: { id: edit.id }
      });

      expect(dbMedia).toBeNull();
      expect(dbEdit).toBeNull();
    });
  });

  describe('Error Handling', () => {
    it('should handle database connection errors gracefully', async () => {
      // Disconnect database to simulate error
      await testContext.prisma.$disconnect();

      const response = await testContext.app.inject({
        method: 'GET',
        url: '/api/projects'
      });

      expect(response.statusCode).toBe(500);

      // Reconnect for other tests
      testContext = await createTestApp();
    });

    it('should validate Content-Type for POST requests', async () => {
      const response = await testContext.app.inject({
        method: 'POST',
        url: '/api/projects',
        payload: 'invalid json',
        headers: {
          'content-type': 'text/plain'
        }
      });

      expect(response.statusCode).toBe(400);
    });

    it('should handle malformed JSON in request body', async () => {
      const response = await testContext.app.inject({
        method: 'POST',
        url: '/api/projects',
        payload: '{ invalid json }',
        headers: {
          'content-type': 'application/json'
        }
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('Schema Validation', () => {
    it('should validate project name length', async () => {
      const longName = 'a'.repeat(256); // Exceeds 255 char limit
      const projectData = createMockProject({ name: longName });

      const response = await testContext.app.inject({
        method: 'POST',
        url: '/api/projects',
        payload: projectData
      });

      expect(response.statusCode).toBe(400);
    });

    it('should accept valid project settings object', async () => {
      const projectData = createMockProject({
        settings: {
          fps: 30,
          resolution: { width: 1920, height: 1080 },
          enablePreview: true,
          metadata: { author: 'test' }
        }
      });

      const response = await testContext.app.inject({
        method: 'POST',
        url: '/api/projects',
        payload: projectData
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.settings).toMatchObject(projectData.settings);
    });
  });
});