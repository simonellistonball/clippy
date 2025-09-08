import { z } from "zod";
import { Tool } from "./types.js";

/**
 * Analysis and information tools
 */

// analysis.transcript
export const analysisTranscript: Tool = {
  name: "analysis.transcript",
  description: "Get or search transcript for media",
  inputSchema: z.object({
    mediaId: z.string().min(1, "Media ID is required"),
    search: z.string().optional(),
    speakerId: z.string().optional(),
    startTime: z.number().min(0).optional(),
    endTime: z.number().positive().optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.getTranscript(args.mediaId, {
      search: args.search,
      speakerId: args.speakerId,
      startTime: args.startTime,
      endTime: args.endTime,
    });
    
    return {
      segments: (result.segments || []).map((segment: any) => ({
        start: segment.start,
        end: segment.end,
        text: segment.text,
        speaker: segment.speaker,
        confidence: segment.confidence || 0,
        words: (segment.words || []).map((word: any) => ({
          word: word.word,
          start: word.start,
          end: word.end,
          confidence: word.confidence || 0,
        })),
      })),
    };
  },
};

// analysis.scenes
export const analysisScenes: Tool = {
  name: "analysis.scenes",
  description: "Get scene detection results",
  inputSchema: z.object({
    mediaId: z.string().min(1, "Media ID is required"),
    threshold: z.number().min(0).max(1).optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.getScenes(args.mediaId, args.threshold);
    
    return {
      scenes: (result.scenes || []).map((scene: any) => ({
        index: scene.index,
        startTime: scene.startTime,
        endTime: scene.endTime,
        duration: scene.duration,
        keyFrame: scene.keyFrame,
        type: scene.type || "cut",
      })),
    };
  },
};

// analysis.summary
export const analysisSummary: Tool = {
  name: "analysis.summary",
  description: "Generate AI summary of media content",
  inputSchema: z.object({
    mediaId: z.string().min(1, "Media ID is required"),
    style: z.enum(["brief", "detailed", "bullet-points", "chapters"]).default("brief"),
    maxLength: z.number().positive().optional(),
    focusTopics: z.array(z.string()).optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.generateSummary(args.mediaId, {
      style: args.style,
      maxLength: args.maxLength,
      focusTopics: args.focusTopics,
    });
    
    return {
      summary: result.summary,
      style: result.style || args.style,
      wordCount: result.wordCount || 0,
      topics: result.topics || [],
      keyPoints: result.keyPoints || [],
    };
  },
};

export const analysisTools = [analysisTranscript, analysisScenes, analysisSummary];