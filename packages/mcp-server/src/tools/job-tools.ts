import { z } from "zod";
import { Tool } from "./types.js";

/**
 * Job management tools
 */

// job.status
export const jobStatus: Tool = {
  name: "job.status",
  description: "Check status of long-running jobs",
  inputSchema: z.object({
    jobId: z.string().min(1, "Job ID is required"),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.getJobStatus(args.jobId);
    
    return {
      jobId: result.id,
      type: result.type,
      status: result.status,
      progress: result.progress || 0,
      startedAt: result.startedAt,
      completedAt: result.completedAt,
      error: result.error,
      result: result.result,
    };
  },
};

// job.cancel
export const jobCancel: Tool = {
  name: "job.cancel",
  description: "Cancel a running job",
  inputSchema: z.object({
    jobId: z.string().min(1, "Job ID is required"),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.cancelJob(args.jobId);
    
    return {
      success: true,
      message: `Job ${args.jobId} has been cancelled`,
      jobId: args.jobId,
    };
  },
};

export const jobTools = [jobStatus, jobCancel];