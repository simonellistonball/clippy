import { z } from "zod";
import { Tool } from "./types.js";

/**
 * Edit operation tools
 */

// edit.list
export const editList: Tool = {
  name: "edit.list",
  description: "List all edits in the current project",
  inputSchema: z.object({
    projectId: z.string().optional(),
    includeVersions: z.boolean().default(false),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.listEdits(args.projectId);
    return {
      edits: result.items.map((edit: any) => ({
        id: edit.id,
        name: edit.name,
        projectId: edit.projectId,
        duration: edit.duration || 0,
        clipCount: edit._count?.clips || 0,
        version: edit.version,
        locked: edit.locked,
        updatedAt: edit.updatedAt,
      })),
      pagination: {
        total: result.total,
        page: result.page,
        pages: result.pages,
        hasNext: result.hasNext,
        hasPrev: result.hasPrev,
      },
    };
  },
};

// edit.create
export const editCreate: Tool = {
  name: "edit.create",
  description: "Create a new edit timeline",
  inputSchema: z.object({
    name: z.string().min(1, "Edit name is required"),
    description: z.string().optional(),
    fps: z.number().positive().default(30),
    resolution: z.object({
      width: z.number().positive(),
      height: z.number().positive(),
    }).optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.createEdit(args);
    return {
      editId: result.id,
      timeline: {
        id: result.id,
        name: result.name,
        duration: 0,
        tracks: [],
      },
    };
  },
};

// edit.open
export const editOpen: Tool = {
  name: "edit.open",
  description: "Open an existing edit for modification",
  inputSchema: z.object({
    editId: z.string().min(1, "Edit ID is required"),
    version: z.number().optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.openEdit(args.editId, args.version);
    return result;
  },
};

// edit.save
export const editSave: Tool = {
  name: "edit.save",
  description: "Save current edit state (creates version)",
  inputSchema: z.object({
    editId: z.string().min(1, "Edit ID is required"),
    description: z.string().optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.saveEdit(args.editId, args.description);
    return result;
  },
};

// edit.addClip
export const editAddClip: Tool = {
  name: "edit.addClip",
  description: "Add a clip to an edit timeline. Supports video, audio, and still images.",
  inputSchema: z.object({
    editId: z.string().min(1, "Edit ID is required"),
    sourceId: z.string().min(1, "Source media ID is required"),
    sourceType: z.enum(["video", "audio", "image"]).optional(),
    inPoint: z.number().min(0).optional(),
    outPoint: z.number().positive().optional(),
    duration: z.number().positive().optional(),
    trackIndex: z.number().min(0).default(0),
    position: z.number().min(0).optional(),
    kenBurns: z.object({
      startRect: z.object({
        x: z.number(),
        y: z.number(),
        width: z.number().positive(),
        height: z.number().positive(),
      }),
      endRect: z.object({
        x: z.number(),
        y: z.number(),
        width: z.number().positive(),
        height: z.number().positive(),
      }),
    }).optional(),
    transitions: z.object({
      in: z.object({
        type: z.enum(["cut", "fade", "dissolve", "wipe", "slide"]),
        duration: z.number().positive(),
      }).optional(),
      out: z.object({
        type: z.enum(["cut", "fade", "dissolve", "wipe", "slide"]),
        duration: z.number().positive(),
      }).optional(),
    }).optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.addClip(args.editId, args);
    return {
      clipId: result.id,
      timeline: {
        duration: result.timeline?.duration || 0,
        clipCount: result.timeline?.clipCount || 0,
      },
    };
  },
};

// edit.removeClip
export const editRemoveClip: Tool = {
  name: "edit.removeClip",
  description: "Remove a clip from the timeline",
  inputSchema: z.object({
    editId: z.string().min(1, "Edit ID is required"),
    clipId: z.string().min(1, "Clip ID is required"),
    ripple: z.boolean().default(true),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.removeClip(args.editId, args.clipId, args.ripple);
    return result;
  },
};

// edit.searchClips
export const editSearchClips: Tool = {
  name: "edit.searchClips",
  description: "Search for clips based on transcript or metadata",
  inputSchema: z.object({
    query: z.string().min(1, "Search query is required"),
    mediaIds: z.array(z.string()).optional(),
    minDuration: z.number().positive().optional(),
    maxDuration: z.number().positive().optional(),
    speakerId: z.string().optional(),
    limit: z.number().positive().default(50),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.searchClips(args.query, args);
    return {
      clips: result.results.map((clip: any) => ({
        mediaId: clip.mediaId,
        start: clip.start,
        end: clip.end,
        transcript: clip.transcript,
        confidence: clip.confidence || 0,
        speakers: clip.speakers || [],
        context: {
          before: clip.context?.before || "",
          after: clip.context?.after || "",
        },
      })),
      total: result.total,
      query: result.query,
    };
  },
};

// edit.export
export const editExport: Tool = {
  name: "edit.export",
  description: "Export edit timeline to various formats",
  inputSchema: z.object({
    editId: z.string().min(1, "Edit ID is required"),
    format: z.enum(["otio", "fcpxml", "edl", "resolve", "premiere"]),
    outputPath: z.string().optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.exportEdit(args.editId, args.format, args.outputPath);
    return {
      path: result.path,
      format: result.format,
      size: result.size || 0,
    };
  },
};

export const editTools = [
  editList,
  editCreate,
  editOpen,
  editSave,
  editAddClip,
  editRemoveClip,
  editSearchClips,
  editExport,
];