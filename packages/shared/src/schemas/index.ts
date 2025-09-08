import { z } from 'zod';
import { MediaType, JobType, JobStatus, WorkerStatus } from '../types/index.js';

// Zod validation schemas for API inputs and outputs

export const CreateProjectSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  settings: z.record(z.any()).optional()
});

export const UpdateProjectSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  settings: z.record(z.any()).optional()
});

export const ImportMediaSchema = z.object({
  path: z.string().min(1),
  projectId: z.string().uuid().optional(),
  type: z.nativeEnum(MediaType).optional(),
  analyze: z.boolean().optional().default(false),
  generateProxy: z.boolean().optional().default(true)
});

export const CreateEditSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  fps: z.number().positive().optional().default(30),
  resolution: z.object({
    width: z.number().positive(),
    height: z.number().positive()
  }).optional()
});

export const AddClipSchema = z.object({
  editId: z.string().uuid(),
  sourceId: z.string().uuid(),
  sourceType: z.nativeEnum(MediaType).optional(),
  inPoint: z.number().min(0).optional(),
  outPoint: z.number().min(0).optional(),
  duration: z.number().positive().optional(),
  trackIndex: z.number().int().min(0).optional().default(0),
  position: z.number().min(0).optional(),
  kenBurns: z.object({
    startRect: z.object({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number()
    }),
    endRect: z.object({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number()
    })
  }).optional(),
  transitions: z.object({
    in: z.object({
      type: z.enum(['cut', 'fade', 'dissolve', 'wipe', 'slide']),
      duration: z.number().positive()
    }).optional(),
    out: z.object({
      type: z.enum(['cut', 'fade', 'dissolve', 'wipe', 'slide']),
      duration: z.number().positive()
    }).optional()
  }).optional()
});

export const SaveClipSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  sourceId: z.string().uuid(),
  inPoint: z.number().min(0).optional(),
  outPoint: z.number().min(0).optional(),
  duration: z.number().positive().optional(),
  tags: z.array(z.string()).optional().default([]),
  projectId: z.string().uuid().optional()
});

export const TranscribeOptionsSchema = z.object({
  language: z.string().optional(),
  model: z.enum(['tiny', 'base', 'small', 'medium', 'large']).optional().default('base'),
  diarization: z.boolean().optional().default(false),
  maxSpeakers: z.number().int().min(1).max(10).optional()
});

export const AnalysisOptionsSchema = z.object({
  types: z.array(z.enum(['transcript', 'scenes', 'speakers', 'audio_levels', 'silence_detection'])),
  transcribeOptions: TranscribeOptionsSchema.optional()
});

export const RenderPresetSchema = z.object({
  name: z.string().min(1),
  resolution: z.object({
    width: z.number().positive(),
    height: z.number().positive()
  }),
  fps: z.number().positive(),
  videoCodec: z.string(),
  videoBitrate: z.number().positive(),
  audioCodec: z.string(),
  audioBitrate: z.number().positive(),
  format: z.string()
});

export const RenderJobSchema = z.object({
  editId: z.string().uuid(),
  outputPath: z.string().optional(),
  preset: RenderPresetSchema,
  watermark: z.object({
    path: z.string(),
    position: z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center']),
    opacity: z.number().min(0).max(1)
  }).optional()
});

export const SearchTranscriptsSchema = z.object({
  query: z.string().min(1),
  mediaIds: z.array(z.string().uuid()).optional(),
  minDuration: z.number().positive().optional(),
  maxDuration: z.number().positive().optional(),
  speakerId: z.string().optional(),
  limit: z.number().int().positive().max(100).optional().default(50)
});

export const HighlightCriteriaSchema = z.object({
  sentiment: z.enum(['positive', 'negative', 'neutral', 'mixed']).optional(),
  energy: z.enum(['high', 'medium', 'low']).optional(),
  keywords: z.array(z.string()).optional(),
  minClipDuration: z.number().positive().optional().default(5),
  maxClipDuration: z.number().positive().optional().default(30),
  speakerBalance: z.boolean().optional().default(false)
});

export const CompileHighlightsSchema = z.object({
  mediaIds: z.array(z.string().uuid()),
  criteria: HighlightCriteriaSchema,
  maxDuration: z.number().positive().optional(),
  transitions: z.string().optional()
});

export const JobCreateSchema = z.object({
  type: z.nativeEnum(JobType),
  payload: z.record(z.any()),
  priority: z.number().int().min(1).max(9).optional().default(5),
  dependsOn: z.string().uuid().optional(),
  projectId: z.string().uuid().optional()
});

// Response schemas
export const ProjectResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().optional(),
  settings: z.record(z.any()).optional(),
  createdAt: z.date(),
  updatedAt: z.date()
});

export const ProjectWithStatsSchema = ProjectResponseSchema.extend({
  stats: z.object({
    totalMedia: z.number(),
    totalDuration: z.number(),
    totalEdits: z.number(),
    totalClips: z.number(),
    storageUsed: z.number()
  })
});

export const MediaFileResponseSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid().nullable(),
  path: z.string(),
  hash: z.string(),
  type: z.nativeEnum(MediaType),
  metadata: z.record(z.any()),
  analysis: z.record(z.any()).nullable(),
  proxyPath: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  project: z.object({
    name: z.string()
  }).optional()
});

export const JobResponseSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid().nullable(),
  type: z.nativeEnum(JobType),
  status: z.nativeEnum(JobStatus),
  priority: z.number(),
  payload: z.record(z.any()),
  progress: z.number().min(0).max(100),
  result: z.any().nullable(),
  error: z.string().nullable(),
  retryCount: z.number().int().min(0),
  maxRetries: z.number().int().min(0),
  dependsOn: z.string().uuid().nullable(),
  createdAt: z.coerce.date(),
  startedAt: z.coerce.date().nullable(),
  completedAt: z.coerce.date().nullable(),
  project: z.object({
    name: z.string()
  }).optional()
});

export const PaginationSchema = z.object({
  page: z.number().int().positive().optional().default(1),
  limit: z.number().int().positive().max(100).optional().default(20),
  sortBy: z.string().optional().default('updatedAt'),
  order: z.enum(['asc', 'desc']).optional().default('desc')
});

export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.any()).optional()
  })
});

// Paginated response schemas
export const PaginatedProjectsResponseSchema = z.object({
  items: z.array(ProjectResponseSchema),
  total: z.number(),
  page: z.number(),
  pages: z.number(),
  hasNext: z.boolean(),
  hasPrev: z.boolean()
});

export const PaginatedMediaResponseSchema = z.object({
  items: z.array(MediaFileResponseSchema),
  total: z.number(),
  page: z.number(),
  pages: z.number(),
  hasNext: z.boolean(),
  hasPrev: z.boolean()
});

export const PaginatedJobsResponseSchema = z.object({
  items: z.array(JobResponseSchema),
  total: z.number(),
  page: z.number(),
  pages: z.number(),
  hasNext: z.boolean(),
  hasPrev: z.boolean()
});

// Edit response schemas
export const EditResponseSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  timeline: z.record(z.any()),
  version: z.number().int(),
  locked: z.boolean(),
  fps: z.number().nullable(),
  resolution: z.object({
    width: z.number().positive(),
    height: z.number().positive()
  }).nullable(),
  createdAt: z.date(),
  updatedAt: z.date()
});

export const UpdateEditSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  timeline: z.record(z.any()).optional(),
  locked: z.boolean().optional(),
  fps: z.number().positive().optional(),
  resolution: z.object({
    width: z.number().positive(),
    height: z.number().positive()
  }).optional()
});

export const PaginatedEditsResponseSchema = z.object({
  items: z.array(EditResponseSchema),
  total: z.number(),
  page: z.number(),
  pages: z.number(),
  hasNext: z.boolean(),
  hasPrev: z.boolean()
});

// Edit history
export const EditHistoryResponseSchema = z.object({
  id: z.string().uuid(),
  editId: z.string().uuid(),
  version: z.number().int(),
  timeline: z.record(z.any()),
  description: z.string().nullable(),
  createdAt: z.date()
});

export const PaginatedEditHistoryResponseSchema = z.object({
  items: z.array(EditHistoryResponseSchema),
  total: z.number(),
  page: z.number(),
  pages: z.number(),
  hasNext: z.boolean(),
  hasPrev: z.boolean()
});

// Analysis job response
export const AnalysisJobResponseSchema = z.object({
  jobId: z.string().uuid()
});

// Search results schema
export const TranscriptSearchResultSchema = z.object({
  id: z.string().uuid(),
  mediaFileId: z.string().uuid(),
  text: z.string(),
  startTime: z.number(),
  endTime: z.number(),
  speaker: z.string().optional(),
  confidence: z.number().min(0).max(1).optional()
});

export const SearchTranscriptsResponseSchema = z.object({
  results: z.array(TranscriptSearchResultSchema),
  total: z.number(),
  query: z.string()
});

// Type inference from schemas
export type CreateProjectInput = z.infer<typeof CreateProjectSchema>;
export type UpdateProjectInput = z.infer<typeof UpdateProjectSchema>;
export type ImportMediaInput = z.infer<typeof ImportMediaSchema>;
export type CreateEditInput = z.infer<typeof CreateEditSchema>;
export type UpdateEditInput = z.infer<typeof UpdateEditSchema>;
export type AddClipInput = z.infer<typeof AddClipSchema>;
export type SaveClipInput = z.infer<typeof SaveClipSchema>;
export type TranscribeOptions = z.infer<typeof TranscribeOptionsSchema>;
export type AnalysisOptions = z.infer<typeof AnalysisOptionsSchema>;
export type RenderPreset = z.infer<typeof RenderPresetSchema>;
export type RenderJobInput = z.infer<typeof RenderJobSchema>;
export type SearchTranscriptsInput = z.infer<typeof SearchTranscriptsSchema>;
export type HighlightCriteria = z.infer<typeof HighlightCriteriaSchema>;
export type CompileHighlightsInput = z.infer<typeof CompileHighlightsSchema>;
export type JobCreateInput = z.infer<typeof JobCreateSchema>;
export type PaginationInput = z.infer<typeof PaginationSchema>;
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;

// Edit related types
export type EditResponse = z.infer<typeof EditResponseSchema>;
export type EditHistoryResponse = z.infer<typeof EditHistoryResponseSchema>;