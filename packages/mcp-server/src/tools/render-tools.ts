import { z } from "zod";
import { Tool } from "./types.js";

/**
 * Rendering tools
 */

// render.preview
export const renderPreview: Tool = {
  name: "render.preview",
  description: "Generate a preview of edit or clip",
  inputSchema: z.object({
    editId: z.string().optional(),
    clipId: z.string().optional(),
    quality: z.enum(["low", "medium", "high"]).default("medium"),
    format: z.enum(["webm", "mp4"]).default("webm"),
    maxDuration: z.number().positive().optional(),
  }).refine(
    (data) => data.editId || data.clipId,
    {
      message: "Either editId or clipId must be provided",
    }
  ),
  execute: async (args, apiClient) => {
    const result = await apiClient.renderPreview(args);
    return {
      previewUrl: result.previewUrl,
      duration: result.duration || 0,
      size: result.size || 0,
      expires: result.expires,
    };
  },
};

// render.export
export const renderExport: Tool = {
  name: "render.export",
  description: "Render final output of edit timeline",
  inputSchema: z.object({
    editId: z.string().min(1, "Edit ID is required"),
    outputPath: z.string().min(1, "Output path is required"),
    preset: z.object({
      name: z.enum(["youtube", "instagram", "tiktok", "custom"]).default("youtube"),
      resolution: z.object({
        width: z.number().positive(),
        height: z.number().positive(),
      }).optional(),
      fps: z.number().positive().optional(),
      videoCodec: z.string().optional(),
      videoBitrate: z.number().positive().optional(),
      audioCodec: z.string().optional(),
      audioBitrate: z.number().positive().optional(),
      format: z.enum(["mp4", "mov", "webm", "avi"]).default("mp4"),
    }),
    watermark: z.object({
      path: z.string(),
      position: z.enum([
        "top-left",
        "top-right",
        "bottom-left",
        "bottom-right",
        "center",
      ]).default("bottom-right"),
      opacity: z.number().min(0).max(1).default(0.8),
    }).optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.renderExport(args);
    return {
      jobId: result.jobId,
      status: result.status || "queued",
      progress: result.progress || 0,
      outputPath: result.outputPath,
      renderTime: result.renderTime,
      fileSize: result.fileSize,
    };
  },
};

export const renderTools = [renderPreview, renderExport];