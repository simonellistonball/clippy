import { z } from "zod";
import { Tool } from "./types.js";

/**
 * Clip library management tools
 */

// clips.save
export const clipsSave: Tool = {
  name: "clips.save",
  description: "Save a clip to the reusable clips library",
  inputSchema: z.object({
    name: z.string().min(1, "Clip name is required"),
    description: z.string().optional(),
    sourceId: z.string().min(1, "Source media ID is required"),
    inPoint: z.number().min(0).optional(),
    outPoint: z.number().positive().optional(),
    duration: z.number().positive().optional(),
    tags: z.array(z.string()).default([]),
    projectId: z.string().optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.saveClip(args);
    return {
      clipId: result.id,
      name: result.name,
      sourceId: result.sourceId,
      duration: result.duration,
    };
  },
};

// clips.list
export const clipsList: Tool = {
  name: "clips.list",
  description: "List saved clips from the library",
  inputSchema: z.object({
    projectId: z.string().optional(),
    tags: z.array(z.string()).optional(),
    sourceType: z.enum(["video", "audio", "image"]).optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.listClips(args);
    return {
      clips: result.items.map((clip: any) => ({
        id: clip.id,
        name: clip.name,
        sourceId: clip.sourceId,
        sourceType: clip.sourceType,
        duration: clip.duration,
        tags: clip.tags || [],
        usageCount: clip.usageCount || 0,
        createdAt: clip.createdAt,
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

// clips.insertFromLibrary
export const clipsInsertFromLibrary: Tool = {
  name: "clips.insertFromLibrary",
  description: "Insert a saved clip into an edit",
  inputSchema: z.object({
    editId: z.string().min(1, "Edit ID is required"),
    clipId: z.string().min(1, "Clip ID is required"),
    position: z.number().min(0).optional(),
    trackIndex: z.number().min(0).default(0),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.insertClipFromLibrary(
      args.editId,
      args.clipId,
      {
        position: args.position,
        trackIndex: args.trackIndex,
      }
    );
    return result;
  },
};

export const clipTools = [clipsSave, clipsList, clipsInsertFromLibrary];