import { z } from "zod";
import { ClippyApiClient } from "../api-client.js";

/**
 * Tool definition interface
 */
export interface Tool {
  name: string;
  description: string;
  inputSchema: z.ZodSchema;
  execute: (args: any, apiClient: ClippyApiClient) => Promise<any>;
}

/**
 * Common result types
 */
export interface ApiResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  jobId?: string;
}

/**
 * Media file metadata
 */
export interface MediaMetadata {
  duration?: number;
  format: string;
  videoCodec?: string;
  audioCodec?: string;
  resolution?: {
    width: number;
    height: number;
  };
  fps?: number;
  bitrate?: number;
  size: number;
}

/**
 * Project information
 */
export interface Project {
  id: string;
  name: string;
  description?: string;
  editCount?: number;
  clipCount?: number;
  lastAccessed?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Media file information
 */
export interface MediaFile {
  id: string;
  path: string;
  hash: string;
  type: 'video' | 'audio' | 'image';
  metadata: MediaMetadata;
  analysis?: {
    transcript?: any;
    scenes?: any;
    speakers?: any;
  };
}

/**
 * Edit timeline information
 */
export interface Edit {
  id: string;
  name: string;
  description?: string;
  projectId: string;
  duration: number;
  clipCount: number;
  version: number;
  locked: boolean;
  updatedAt: string;
}

/**
 * Job status information
 */
export interface Job {
  jobId: string;
  type: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  startedAt?: string;
  completedAt?: string;
  error?: string;
  result?: any;
}