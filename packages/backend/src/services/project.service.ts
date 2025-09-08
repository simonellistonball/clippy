import { BaseService, NotFoundError } from './base.service.js';
import type { CreateProjectInput, UpdateProjectInput, PaginationInput } from '@clippy/shared';
import type { Project } from '../generated/prisma-client/index.js';

export interface ProjectWithStats extends Project {
  stats: {
    totalMedia: number;
    totalDuration: number;
    totalEdits: number;
    totalClips: number;
    storageUsed: number;
  };
}

export class ProjectService extends BaseService {
  async create(data: CreateProjectInput): Promise<Project> {
    const project = await this.prisma.project.create({
      data: {
        name: data.name,
        description: data.description,
        settings: data.settings || {}
      }
    });

    this.emitUpdate('project', project.id, project);
    return project;
  }

  async list(options: Partial<PaginationInput> = {}) {
    const { page = 1, limit = 20, sortBy = 'updatedAt', order = 'desc' } = options;
    const query = this.buildPaginationQuery(page, limit, sortBy, order);

    const [items, total] = await Promise.all([
      this.prisma.project.findMany({
        ...query,
        include: {
          _count: {
            select: { 
              media: true, 
              edits: true, 
              clips: true 
            }
          }
        }
      }),
      this.prisma.project.count()
    ]);

    return this.formatPaginatedResponse(items, total, page, limit);
  }

  async getById(id: string): Promise<Project> {
    if (!this.isValidUUID(id)) {
      throw new NotFoundError('Project', id);
    }

    const project = await this.prisma.project.findUnique({
      where: { id }
    });

    if (!project) {
      throw new NotFoundError('Project', id);
    }

    return project;
  }

  async getWithStats(id: string): Promise<ProjectWithStats> {
    const cacheKey = this.generateCacheKey('project', id, 'stats');
    
    // Try cache first
    const cached = await this.getCache<ProjectWithStats>(cacheKey);
    if (cached) {
      return cached;
    }

    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        media: {
          select: {
            id: true,
            type: true,
            metadata: true
          }
        },
        edits: {
          select: {
            id: true,
            name: true,
            updatedAt: true
          }
        },
        clips: {
          select: {
            id: true,
            duration: true
          }
        }
      }
    });

    if (!project) {
      throw new NotFoundError('Project', id);
    }

    const stats = {
      ...project,
      stats: {
        totalMedia: project.media.length,
        totalDuration: this.calculateTotalDuration(project.media),
        totalEdits: project.edits.length,
        totalClips: project.clips.length,
        storageUsed: await this.calculateStorageUsed(project.id)
      }
    };

    // Cache for 5 minutes
    await this.setCache(cacheKey, stats, 300);
    
    return stats;
  }

  async update(id: string, data: UpdateProjectInput): Promise<Project> {
    if (!this.isValidUUID(id)) {
      throw new NotFoundError('Project', id);
    }

    const project = await this.prisma.project.update({
      where: { id },
      data: {
        name: data.name,
        description: data.description,
        settings: data.settings
      }
    });

    // Invalidate cache
    const cacheKeys = [
      this.generateCacheKey('project', id),
      this.generateCacheKey('project', id, 'stats')
    ];
    await this.invalidateCache(cacheKeys);

    this.emitUpdate('project', project.id, project);
    return project;
  }

  async delete(id: string): Promise<void> {
    if (!this.isValidUUID(id)) {
      throw new NotFoundError('Project', id);
    }

    await this.prisma.project.delete({
      where: { id }
    });

    // Invalidate cache
    const cacheKeys = [
      this.generateCacheKey('project', id),
      this.generateCacheKey('project', id, 'stats')
    ];
    await this.invalidateCache(cacheKeys);

    this.emitUpdate('project', id, { deleted: true });
  }

  async open(id: string): Promise<Project> {
    const project = await this.getById(id);
    
    // Update last accessed time
    const updated = await this.prisma.project.update({
      where: { id },
      data: { updatedAt: new Date() }
    });

    this.emitUpdate('project', project.id, { ...updated, opened: true });
    return updated;
  }

  private calculateTotalDuration(mediaFiles: any[]): number {
    return mediaFiles.reduce((total, media) => {
      const duration = media.metadata?.duration || 0;
      return total + duration;
    }, 0);
  }

  private async calculateStorageUsed(projectId: string): Promise<number> {
    const mediaFiles = await this.prisma.mediaFile.findMany({
      where: { projectId },
      select: { metadata: true }
    });

    return mediaFiles.reduce((total, media) => {
      const size = media.metadata?.size || 0;
      return total + size;
    }, 0);
  }
}