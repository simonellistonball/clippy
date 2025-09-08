import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    // Add auth token if available
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Handle unauthorized access
      localStorage.removeItem('auth_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Types
export interface Project {
  id: string;
  name: string;
  description?: string;
  editCount: number;
  clipCount: number;
  lastAccessed: string;
  createdAt: string;
  updatedAt: string;
}

export interface MediaFile {
  id: string;
  path: string;
  type: 'video' | 'audio' | 'image';
  metadata: {
    duration?: number;
    format: string;
    resolution?: {
      width: number;
      height: number;
    };
    size: number;
  };
  analysisStatus: {
    transcript: 'pending' | 'processing' | 'completed' | 'failed';
    scenes: 'pending' | 'processing' | 'completed' | 'failed';
    speakers: 'pending' | 'processing' | 'completed' | 'failed';
  };
}

export interface Edit {
  id: string;
  name: string;
  projectId: string;
  duration: number;
  clipCount: number;
  version: number;
  locked: boolean;
  updatedAt: string;
}

export interface Job {
  jobId: string;
  type: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

// API Functions
export const projectsApi = {
  list: () => api.get<{ items: Project[], total: number, page: number, pages: number, hasNext: boolean, hasPrev: boolean }>('/api/projects'),
  create: (data: { name: string; description?: string }) =>
    api.post<Project>('/api/projects', data),
  get: (id: string) => api.get<Project>(`/api/projects/${id}`),
};

export const mediaApi = {
  list: (params?: { projectId?: string; filter?: any }) =>
    api.get<{ media: MediaFile[] }>('/api/media', { params }),
  import: (data: {
    path: string;
    type?: string;
    analyze?: boolean;
    generateProxy?: boolean;
    projectId?: string;
  }) => api.post<{ mediaId: string; info: MediaFile }>('/api/media/import', data),
  analyze: (mediaId: string, types: string[]) =>
    api.post<{ jobId: string }>(`/api/media/${mediaId}/analyze`, { types }),
  delete: (mediaId: string, deleteProxy = true) =>
    api.delete(`/api/media/${mediaId}`, { data: { deleteProxy } }),
};

export const editsApi = {
  list: (params?: { projectId?: string }) =>
    api.get<{ edits: Edit[] }>('/api/edits', { params }),
  create: (data: {
    name: string;
    description?: string;
    fps?: number;
    resolution?: { width: number; height: number };
  }) => api.post<{ editId: string; timeline: any }>('/api/edits', data),
  get: (editId: string, version?: number) =>
    api.get<Edit>(`/api/edits/${editId}`, { params: version ? { version } : undefined }),
  save: (editId: string, description?: string) =>
    api.post(`/api/edits/${editId}/save`, { description }),
};

export const jobsApi = {
  get: (jobId: string) => api.get<Job>(`/api/jobs/${jobId}`),
  cancel: (jobId: string) => api.post(`/api/jobs/${jobId}/cancel`),
};