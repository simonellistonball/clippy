import axios, { AxiosInstance, AxiosError } from "axios";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

/**
 * API Client for communicating with Clippy backend service
 */
export class ClippyApiClient {
  private client: AxiosInstance;

  constructor(baseURL: string) {
    this.client = axios.create({
      baseURL,
      timeout: 30000, // 30 second timeout
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response) {
          // The request was made and the server responded with a status code
          // that falls out of the range of 2xx
          throw new McpError(
            ErrorCode.InternalError,
            `API Error: ${error.response.status} - ${error.response.statusText}`,
            error.response.data
          );
        } else if (error.request) {
          // The request was made but no response was received
          throw new McpError(
            ErrorCode.InternalError,
            "No response from Clippy backend service. Make sure it's running."
          );
        } else {
          // Something happened in setting up the request that triggered an Error
          throw new McpError(
            ErrorCode.InternalError,
            `Request setup error: ${error.message}`
          );
        }
      }
    );
  }

  /**
   * Ensures pagination and numeric parameters are properly converted to numbers
   */
  private normalizeParams(params: any): any {
    if (!params) return params;
    
    const normalized = { ...params };
    const numericFields = ['page', 'limit', 'offset', 'size', 'minDuration', 'maxDuration', 'threshold'];
    
    for (const field of numericFields) {
      if (normalized[field] !== undefined && normalized[field] !== null) {
        const value = normalized[field];
        if (typeof value === 'string') {
          const parsed = parseInt(value, 10);
          if (!isNaN(parsed)) {
            normalized[field] = parsed;
          }
        } else if (typeof value === 'number') {
          normalized[field] = value;
        }
      }
    }
    
    return normalized;
  }

  // Project Management
  async createProject(data: { name: string; description?: string }) {
    const response = await this.client.post('/api/projects', data);
    return response.data;
  }

  async listProjects() {
    const response = await this.client.get('/api/projects');
    return response.data;
  }

  async getProject(id: string) {
    const response = await this.client.get(`/api/projects/${id}`);
    return response.data;
  }

  async openProject(id: string) {
    // "Opening" a project is client-side concept - just get project details
    const response = await this.client.get(`/api/projects/${id}`);
    return response.data;
  }

  // Media Management
  async importMedia(data: {
    path: string;
    type?: string;
    analyze?: boolean;
    generateProxy?: boolean;
    projectId?: string;
  }) {
    const response = await this.client.post('/api/media/import', data);
    return response.data;
  }

  async listMedia(params?: { filter?: any }) {
    const normalizedParams = this.normalizeParams(params);
    const response = await this.client.get('/api/media', { params: normalizedParams });
    return response.data;
  }

  async analyzeMedia(mediaId: string, types: string[]) {
    const response = await this.client.post(`/api/media/${mediaId}/analyze`, { types });
    return response.data;
  }

  async deleteMedia(mediaId: string, deleteProxy = true) {
    const response = await this.client.delete(`/api/media/${mediaId}`, {
      data: { deleteProxy }
    });
    return response.data;
  }

  async searchTranscripts(query: string, options?: any) {
    const params = this.normalizeParams({ q: query, ...options });
    const response = await this.client.get('/api/media/search', { params });
    return response.data;
  }

  // Edit Operations
  async listEdits(projectId?: string, params?: any) {
    const queryParams = this.normalizeParams({ projectId, ...params });
    const response = await this.client.get('/api/edits', {
      params: queryParams.projectId ? queryParams : undefined
    });
    return response.data;
  }

  async createEdit(data: {
    name: string;
    description?: string;
    fps?: number;
    resolution?: { width: number; height: number };
  }) {
    const response = await this.client.post('/api/edits', data);
    return response.data;
  }

  async openEdit(editId: string, version?: number) {
    const response = await this.client.get(`/api/edits/${editId}`, {
      params: version ? { version } : undefined
    });
    return response.data;
  }

  async saveEdit(editId: string, description?: string) {
    const response = await this.client.post(`/api/edits/${editId}/save`, {
      description
    });
    return response.data;
  }

  async addClip(editId: string, clipData: any) {
    const response = await this.client.post(`/api/edits/${editId}/clips`, clipData);
    return response.data;
  }

  async removeClip(editId: string, clipId: string, ripple = true) {
    const response = await this.client.delete(`/api/edits/${editId}/clips/${clipId}`, {
      data: { ripple }
    });
    return response.data;
  }

  async searchClips(query: string, options?: any) {
    const params = this.normalizeParams({ q: query, ...options });
    const response = await this.client.get('/api/clips/search', { params });
    return response.data;
  }

  async exportEdit(editId: string, format: string, outputPath?: string) {
    const response = await this.client.post(`/api/edits/${editId}/export`, {
      format,
      outputPath
    });
    return response.data;
  }

  // Clip Library
  async saveClip(clipData: any) {
    const response = await this.client.post('/api/clips', clipData);
    return response.data;
  }

  async listClips(params?: any) {
    const normalizedParams = this.normalizeParams(params);
    const response = await this.client.get('/api/clips', { params: normalizedParams });
    return response.data;
  }

  async insertClipFromLibrary(editId: string, clipId: string, options?: any) {
    const response = await this.client.post(`/api/edits/${editId}/clips/library`, {
      clipId,
      ...options
    });
    return response.data;
  }

  // Intelligent Compilation
  async createHighlights(data: {
    mediaIds: string[];
    criteria: any;
    maxDuration?: number;
    transitions?: string;
  }) {
    const response = await this.client.post('/api/compile/highlights', data);
    return response.data;
  }

  async compileByTopic(data: {
    mediaIds: string[];
    topics: string[];
    minRelevance?: number;
    groupByTopic?: boolean;
    includeContext?: number;
  }) {
    const response = await this.client.post('/api/compile/topics', data);
    return response.data;
  }

  async removeSilence(data: {
    mediaId: string;
    silenceThreshold?: number;
    minSilenceDuration?: number;
    padding?: number;
  }) {
    const response = await this.client.post('/api/compile/remove-silence', data);
    return response.data;
  }

  // Rendering
  async renderPreview(data: {
    editId?: string;
    clipId?: string;
    quality?: string;
    format?: string;
    maxDuration?: number;
  }) {
    const response = await this.client.post('/api/render/preview', data);
    return response.data;
  }

  async renderExport(data: {
    editId: string;
    outputPath: string;
    preset: any;
    watermark?: any;
  }) {
    const response = await this.client.post('/api/render/export', data);
    return response.data;
  }

  // Analysis & Information
  async getTranscript(mediaId: string, options?: any) {
    const params = this.normalizeParams(options);
    const response = await this.client.get(`/api/analysis/${mediaId}/transcript`, { params });
    return response.data;
  }

  async getScenes(mediaId: string, threshold?: number) {
    const params = this.normalizeParams(threshold ? { threshold } : undefined);
    const response = await this.client.get(`/api/analysis/${mediaId}/scenes`, { params });
    return response.data;
  }

  async generateSummary(mediaId: string, options?: any) {
    const response = await this.client.post(`/api/analysis/${mediaId}/summary`, options);
    return response.data;
  }

  // Job Management
  async getJobStatus(jobId: string) {
    const response = await this.client.get(`/api/jobs/${jobId}`);
    return response.data;
  }

  async cancelJob(jobId: string) {
    const response = await this.client.post(`/api/jobs/${jobId}/cancel`);
    return response.data;
  }
}