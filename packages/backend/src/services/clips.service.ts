import { BaseService, NotFoundError, ValidationError } from './base.service.js';
import type { SavedClip, MediaType } from '@clippy/shared';
import type { SaveClipInput } from '@clippy/shared';

interface ClipsSearchOptions {
  projectId?: string;
  tags?: string[];
  sourceType?: MediaType;
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
}

interface PaginatedClipsResponse {
  items: SavedClip[];
  total: number;
  page: number;
  pages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export class ClipsService extends BaseService {
  async listClips(options: ClipsSearchOptions = {}): Promise<PaginatedClipsResponse> {
    const {
      projectId,
      tags,
      sourceType,
      page = 1,
      limit = 20,
      sortBy = 'updatedAt',
      order = 'desc',
    } = options;

    const skip = (page - 1) * limit;
    
    const where: any = {};
    
    if (projectId) {
      where.projectId = projectId;
    }
    
    if (tags && tags.length > 0) {
      where.tags = {
        hasSome: tags,
      };
    }
    
    if (sourceType) {
      where.sourceType = sourceType;
    }

    const [items, total] = await Promise.all([
      this.prisma.savedClip.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          [sortBy]: order,
        },
        include: {
          source: {
            select: {
              id: true,
              path: true,
              type: true,
              metadata: true,
            },
          },
          project: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),
      this.prisma.savedClip.count({ where }),
    ]);

    const pages = Math.ceil(total / limit);

    return {
      items: items as SavedClip[],
      total,
      page,
      pages,
      hasNext: page < pages,
      hasPrev: page > 1,
    };
  }

  async saveClip(input: SaveClipInput): Promise<SavedClip> {
    const { name, description, sourceId, inPoint, outPoint, duration, tags, projectId } = input;

    // Validate the source media exists
    const sourceMedia = await this.prisma.mediaFile.findUnique({
      where: { id: sourceId },
    });

    if (!sourceMedia) {
      throw new NotFoundError('Source media not found');
    }

    // Calculate duration if not provided
    let clipDuration = duration;
    if (!clipDuration && inPoint !== undefined && outPoint !== undefined) {
      clipDuration = outPoint - inPoint;
    }

    if (!clipDuration) {
      throw new ValidationError('Duration must be provided or calculable from inPoint/outPoint');
    }

    // Validate time points for video/audio
    if (sourceMedia.type !== 'IMAGE') {
      const mediaMetadata = sourceMedia.metadata as any;
      const mediaDuration = mediaMetadata?.duration;
      
      if (inPoint !== undefined && inPoint < 0) {
        throw new ValidationError('inPoint cannot be negative');
      }
      
      if (outPoint !== undefined && mediaDuration && outPoint > mediaDuration) {
        throw new ValidationError('outPoint cannot exceed media duration');
      }
      
      if (inPoint !== undefined && outPoint !== undefined && inPoint >= outPoint) {
        throw new ValidationError('inPoint must be less than outPoint');
      }
    }

    // Extract transcript if available
    let transcript: string | undefined;
    if (sourceMedia.analysis) {
      const analysis = sourceMedia.analysis as any;
      if (analysis.transcript && analysis.transcript.segments) {
        // Filter transcript segments within the clip time range
        const segments = analysis.transcript.segments.filter((segment: any) => {
          if (inPoint === undefined || outPoint === undefined) return true;
          return segment.start >= inPoint && segment.end <= outPoint;
        });
        transcript = segments.map((segment: any) => segment.text).join(' ');
      }
    }

    const savedClip = await this.prisma.savedClip.create({
      data: {
        name,
        description,
        sourceId,
        projectId,
        sourceType: sourceMedia.type,
        startTime: inPoint,
        endTime: outPoint,
        duration: clipDuration,
        transcript,
        tags: tags || [],
        metadata: {
          originalMediaPath: sourceMedia.path,
          createdFrom: 'api',
        },
      },
      include: {
        source: {
          select: {
            id: true,
            path: true,
            type: true,
            metadata: true,
          },
        },
        project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return savedClip as SavedClip;
  }

  async getClip(id: string): Promise<SavedClip> {
    const clip = await this.prisma.savedClip.findUnique({
      where: { id },
      include: {
        source: {
          select: {
            id: true,
            path: true,
            type: true,
            metadata: true,
          },
        },
        project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!clip) {
      throw new NotFoundError('Clip not found');
    }

    return clip as SavedClip;
  }

  async deleteClip(id: string): Promise<void> {
    const clip = await this.prisma.savedClip.findUnique({
      where: { id },
    });

    if (!clip) {
      throw new NotFoundError('Clip not found');
    }

    await this.prisma.savedClip.delete({
      where: { id },
    });
  }

  async updateClip(id: string, updates: Partial<SaveClipInput>): Promise<SavedClip> {
    const existingClip = await this.prisma.savedClip.findUnique({
      where: { id },
    });

    if (!existingClip) {
      throw new NotFoundError('Clip not found');
    }

    const updatedClip = await this.prisma.savedClip.update({
      where: { id },
      data: {
        ...updates,
        updatedAt: new Date(),
      },
      include: {
        source: {
          select: {
            id: true,
            path: true,
            type: true,
            metadata: true,
          },
        },
        project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return updatedClip as SavedClip;
  }

  async incrementUsageCount(id: string): Promise<void> {
    await this.prisma.savedClip.update({
      where: { id },
      data: {
        usageCount: {
          increment: 1,
        },
      },
    });
  }

  async searchClipsByTags(tags: string[], projectId?: string): Promise<SavedClip[]> {
    const where: any = {
      tags: {
        hasSome: tags,
      },
    };

    if (projectId) {
      where.projectId = projectId;
    }

    const clips = await this.prisma.savedClip.findMany({
      where,
      orderBy: {
        updatedAt: 'desc',
      },
      include: {
        source: {
          select: {
            id: true,
            path: true,
            type: true,
            metadata: true,
          },
        },
        project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return clips as SavedClip[];
  }
}