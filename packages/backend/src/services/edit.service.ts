import { Edit, EditHistory } from '@clippy/shared';
import { CreateEditInput, UpdateEditInput, PaginationInput } from '@clippy/shared';
import { BaseService } from './base.service.js';

export interface EditQueryOptions extends PaginationInput {
  projectId?: string;
  locked?: boolean;
}

export interface EditHistoryQueryOptions extends PaginationInput {
  editId: string;
}

export class EditService extends BaseService {
  // List edits with pagination and filters
  async list(options: EditQueryOptions = {}) {
    const {
      page = 1,
      limit = 20,
      sortBy = 'updatedAt',
      order = 'desc',
      projectId,
      locked
    } = options;

    const offset = (page - 1) * limit;

    // Build where conditions
    const where: any = {};
    if (projectId) where.projectId = projectId;
    if (locked !== undefined) where.locked = locked;

    // Execute queries in parallel
    const [items, total] = await Promise.all([
      this.prisma.edit.findMany({
        where,
        skip: offset,
        take: limit,
        orderBy: { [sortBy]: order },
        include: {
          project: {
            select: {
              name: true
            }
          }
        }
      }),
      this.prisma.edit.count({ where })
    ]);

    const pages = Math.ceil(total / limit);

    return {
      items,
      total,
      page,
      pages,
      hasNext: page < pages,
      hasPrev: page > 1
    };
  }

  // Get edit by ID
  async getById(id: string): Promise<Edit> {
    const edit = await this.prisma.edit.findUnique({
      where: { id },
      include: {
        project: {
          select: {
            name: true
          }
        }
      }
    });

    if (!edit) {
      throw this.createError('EDIT_NOT_FOUND', 'Edit not found', 404);
    }

    return edit;
  }

  // Create new edit
  async create(data: CreateEditInput): Promise<Edit> {
    // Verify project exists
    const project = await this.prisma.project.findUnique({
      where: { id: data.projectId }
    });

    if (!project) {
      throw this.createError('PROJECT_NOT_FOUND', 'Project not found', 404);
    }

    // Create initial timeline structure if not provided
    const defaultTimeline = {
      version: '1.0',
      schema: 'otio_schema',
      tracks: [],
      markers: []
    };

    const edit = await this.prisma.edit.create({
      data: {
        projectId: data.projectId,
        name: data.name,
        description: data.description,
        timeline: defaultTimeline,
        version: 1,
        fps: data.fps,
        resolution: data.resolution
      },
      include: {
        project: {
          select: {
            name: true
          }
        }
      }
    });

    // Create initial history entry
    await this.prisma.editHistory.create({
      data: {
        editId: edit.id,
        version: 1,
        timeline: defaultTimeline,
        description: 'Initial edit created'
      }
    });

    this.events.emit('edit:created', { editId: edit.id, projectId: data.projectId });

    return edit;
  }

  // Update edit
  async update(id: string, data: UpdateEditInput): Promise<Edit> {
    const existingEdit = await this.prisma.edit.findUnique({
      where: { id }
    });

    if (!existingEdit) {
      throw this.createError('EDIT_NOT_FOUND', 'Edit not found', 404);
    }

    if (existingEdit.locked && !data.locked) {
      throw this.createError('EDIT_LOCKED', 'Cannot modify locked edit', 409);
    }

    // If timeline is being updated, create a history entry and increment version
    let updateData: any = { ...data };
    
    if (data.timeline) {
      updateData.version = existingEdit.version + 1;
      
      // Check if history entry already exists for this version
      const existingHistory = await this.prisma.editHistory.findFirst({
        where: { editId: id, version: existingEdit.version }
      });
      
      // Only create history entry if it doesn't exist
      if (!existingHistory) {
        await this.prisma.editHistory.create({
          data: {
            editId: id,
            version: existingEdit.version,
            timeline: existingEdit.timeline,
            description: `Version ${existingEdit.version} backup`
          }
        });
      }
    }

    const updatedEdit = await this.prisma.edit.update({
      where: { id },
      data: updateData,
      include: {
        project: {
          select: {
            name: true
          }
        }
      }
    });

    this.events.emit('edit:updated', { editId: id, projectId: updatedEdit.projectId });

    return updatedEdit;
  }

  // Delete edit
  async delete(id: string): Promise<void> {
    const edit = await this.prisma.edit.findUnique({
      where: { id }
    });

    if (!edit) {
      throw this.createError('EDIT_NOT_FOUND', 'Edit not found', 404);
    }

    if (edit.locked) {
      throw this.createError('EDIT_LOCKED', 'Cannot delete locked edit', 409);
    }

    // Delete edit (cascading delete will handle history and clip usages)
    await this.prisma.edit.delete({
      where: { id }
    });

    this.events.emit('edit:deleted', { editId: id, projectId: edit.projectId });
  }

  // Duplicate edit
  async duplicate(id: string, name?: string): Promise<Edit> {
    const originalEdit = await this.prisma.edit.findUnique({
      where: { id }
    });

    if (!originalEdit) {
      throw this.createError('EDIT_NOT_FOUND', 'Edit not found', 404);
    }

    const duplicatedEdit = await this.prisma.edit.create({
      data: {
        projectId: originalEdit.projectId,
        name: name || `${originalEdit.name} (Copy)`,
        description: originalEdit.description,
        timeline: originalEdit.timeline,
        version: 1,
        locked: false
      },
      include: {
        project: {
          select: {
            name: true
          }
        }
      }
    });

    // Create initial history entry for duplicate
    await this.prisma.editHistory.create({
      data: {
        editId: duplicatedEdit.id,
        version: 1,
        timeline: duplicatedEdit.timeline,
        description: `Duplicated from edit ${originalEdit.name}`
      }
    });

    this.events.emit('edit:duplicated', { 
      editId: duplicatedEdit.id, 
      originalEditId: id,
      projectId: duplicatedEdit.projectId 
    });

    return duplicatedEdit;
  }

  // Get edit history
  async getHistory(options: EditHistoryQueryOptions) {
    const { editId, page = 1, limit = 20, sortBy = 'version', order = 'desc' } = options;

    // Verify edit exists
    const edit = await this.prisma.edit.findUnique({
      where: { id: editId }
    });

    if (!edit) {
      throw this.createError('EDIT_NOT_FOUND', 'Edit not found', 404);
    }

    const offset = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.editHistory.findMany({
        where: { editId },
        skip: offset,
        take: limit,
        orderBy: { [sortBy]: order }
      }),
      this.prisma.editHistory.count({ where: { editId } })
    ]);

    const pages = Math.ceil(total / limit);

    return {
      items,
      total,
      page,
      pages,
      hasNext: page < pages,
      hasPrev: page > 1
    };
  }

  // Restore from history version
  async restoreFromHistory(editId: string, version: number): Promise<Edit> {
    const edit = await this.prisma.edit.findUnique({
      where: { id: editId }
    });

    if (!edit) {
      throw this.createError('EDIT_NOT_FOUND', 'Edit not found', 404);
    }

    if (edit.locked) {
      throw this.createError('EDIT_LOCKED', 'Cannot modify locked edit', 409);
    }

    const historyEntry = await this.prisma.editHistory.findFirst({
      where: { editId, version }
    });

    if (!historyEntry) {
      throw this.createError('HISTORY_NOT_FOUND', 'History version not found', 404);
    }

    // Save current version to history before restoring
    await this.prisma.editHistory.create({
      data: {
        editId,
        version: edit.version,
        timeline: edit.timeline,
        description: `Backup before restore to version ${version}`
      }
    });

    // Restore timeline from history
    const updatedEdit = await this.prisma.edit.update({
      where: { id: editId },
      data: {
        timeline: historyEntry.timeline,
        version: edit.version + 1
      },
      include: {
        project: {
          select: {
            name: true
          }
        }
      }
    });

    this.events.emit('edit:restored', { editId, version, projectId: updatedEdit.projectId });

    return updatedEdit;
  }

  // Lock/unlock edit
  async toggleLock(id: string): Promise<Edit> {
    const edit = await this.prisma.edit.findUnique({
      where: { id }
    });

    if (!edit) {
      throw this.createError('EDIT_NOT_FOUND', 'Edit not found', 404);
    }

    const updatedEdit = await this.prisma.edit.update({
      where: { id },
      data: {
        locked: !edit.locked
      },
      include: {
        project: {
          select: {
            name: true
          }
        }
      }
    });

    this.events.emit('edit:lock_toggled', { editId: id, locked: updatedEdit.locked });

    return updatedEdit;
  }
}