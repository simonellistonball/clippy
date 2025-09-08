import { z } from "zod";
import { Tool } from "./types.js";

/**
 * Media management tools
 */

// media.import
export const mediaImport: Tool = {
  name: "media.import",
  description: "Import a media file into the system for processing. Supports video, audio, and still images.",
  inputSchema: z.object({
    path: z.string().min(1, "File path is required"),
    type: z.enum(["video", "audio", "image"]).optional(),
    analyze: z.boolean().default(false),
    generateProxy: z.boolean().optional(),
    projectId: z.string().optional(),
  }),
  execute: async (args, apiClient) => {
    // Convert type to uppercase for API compatibility
    const apiArgs = {
      ...args,
      type: args.type ? args.type.toUpperCase() : undefined
    };
    const result = await apiClient.importMedia(apiArgs);
    return {
      mediaId: result.id,
      info: {
        id: result.id,
        path: result.path,
        hash: result.hash,
        metadata: result.metadata,
      },
    };
  },
};

// media.list
export const mediaList: Tool = {
  name: "media.list",
  description: "List all imported media files with optional filtering",
  inputSchema: z.object({
    filter: z.object({
      format: z.string().optional(),
      minDuration: z.number().optional(),
      maxDuration: z.number().optional(),
      hasTranscript: z.boolean().optional(),
    }).optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.listMedia(args);
    return {
      media: result.items.map((media: any) => ({
        id: media.id,
        path: media.path,
        metadata: media.metadata,
        analysisStatus: {
          transcript: media.analysis?.transcript ? "completed" : "pending",
          scenes: media.analysis?.scenes ? "completed" : "pending",
          speakers: media.analysis?.speakers ? "completed" : "pending",
        },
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

// media.analyze
export const mediaAnalyze: Tool = {
  name: "media.analyze",
  description: "Perform analysis on imported media",
  inputSchema: z.object({
    mediaId: z.string().min(1, "Media ID is required"),
    types: z.array(
      z.enum([
        "transcript",
        "scenes",
        "speakers",
        "audio_levels",
        "silence_detection",
      ])
    ).min(1, "At least one analysis type is required"),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.analyzeMedia(args.mediaId, args.types);
    return {
      jobId: result.jobId,
      status: result.status,
      progress: result.progress || 0,
      results: result.results || {},
    };
  },
};

// media.delete
export const mediaDelete: Tool = {
  name: "media.delete",
  description: "Remove media file from the system (does not delete original file)",
  inputSchema: z.object({
    mediaId: z.string().min(1, "Media ID is required"),
    deleteProxy: z.boolean().default(true),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.deleteMedia(args.mediaId, args.deleteProxy);
    return { success: true, message: "Media file removed successfully" };
  },
};

export const mediaTools = [mediaImport, mediaList, mediaAnalyze, mediaDelete];