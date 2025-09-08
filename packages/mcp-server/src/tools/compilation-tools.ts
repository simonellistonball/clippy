import { z } from "zod";
import { Tool } from "./types.js";

/**
 * Intelligent compilation tools
 */

// compile.highlights
export const compileHighlights: Tool = {
  name: "compile.highlights",
  description: "Automatically create a highlight reel based on criteria",
  inputSchema: z.object({
    mediaIds: z.array(z.string().min(1)).min(1, "At least one media ID is required"),
    criteria: z.object({
      sentiment: z.enum(["positive", "negative", "neutral", "mixed"]).optional(),
      energy: z.enum(["high", "medium", "low"]).optional(),
      keywords: z.array(z.string()).optional(),
      minClipDuration: z.number().positive().optional(),
      maxClipDuration: z.number().positive().optional(),
      speakerBalance: z.boolean().default(false),
    }),
    maxDuration: z.number().positive().optional(),
    transitions: z.string().optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.createHighlights(args);
    return {
      editId: result.editId,
      clipCount: result.clipCount || 0,
      totalDuration: result.totalDuration || 0,
      clips: (result.clips || []).map((clip: any) => ({
        mediaId: clip.mediaId,
        start: clip.start,
        end: clip.end,
        score: clip.score || 0,
        reason: clip.reason || "Selected by criteria",
      })),
    };
  },
};

// compile.byTopic
export const compileByTopic: Tool = {
  name: "compile.byTopic",
  description: "Create compilation of clips related to specific topics",
  inputSchema: z.object({
    mediaIds: z.array(z.string().min(1)).min(1, "At least one media ID is required"),
    topics: z.array(z.string().min(1)).min(1, "At least one topic is required"),
    minRelevance: z.number().min(0).max(1).default(0.5),
    groupByTopic: z.boolean().default(false),
    includeContext: z.number().min(0).default(0),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.compileByTopic(args);
    return {
      editId: result.editId,
      clips: result.clips || [],
      topics: result.topics || args.topics,
    };
  },
};

// compile.removeSilence
export const compileRemoveSilence: Tool = {
  name: "compile.removeSilence",
  description: "Create edit with silence removed",
  inputSchema: z.object({
    mediaId: z.string().min(1, "Media ID is required"),
    silenceThreshold: z.number().default(-30),
    minSilenceDuration: z.number().positive().default(1.0),
    padding: z.number().min(0).default(0.1),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.removeSilence(args);
    return {
      editId: result.editId,
      originalDuration: result.originalDuration || 0,
      newDuration: result.newDuration || 0,
      silenceRemoved: result.silenceRemoved || 0,
      clipsCreated: result.clipsCreated || 0,
    };
  },
};

export const compilationTools = [compileHighlights, compileByTopic, compileRemoveSilence];