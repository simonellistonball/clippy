// Core domain types for the Clippy video editing system

export interface Project {
  id: string;
  name: string;
  description?: string;
  settings?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface MediaFile {
  id: string;
  projectId?: string;
  path: string;
  hash: string;
  type: MediaType;
  metadata: MediaMetadata;
  analysis?: MediaAnalysis;
  proxyPath?: string;
  createdAt: Date;
  updatedAt: Date;
}

export enum MediaType {
  VIDEO = 'VIDEO',
  AUDIO = 'AUDIO',
  IMAGE = 'IMAGE'
}

export interface MediaMetadata {
  duration?: number;        // seconds (video/audio only)
  format: string;          // container format
  videoCodec?: string;
  audioCodec?: string;
  resolution?: Resolution;
  fps?: number;            // frames per second (video only)
  bitrate?: number;        // total bitrate
  size: number;           // file size in bytes
}

export interface Resolution {
  width: number;
  height: number;
}

export interface MediaAnalysis {
  transcript?: TranscriptData;
  scenes?: SceneData[];
  speakers?: SpeakerData[];
  audioLevels?: AudioLevel[];
  imageAnalysis?: ImageData;
}

export interface TranscriptData {
  segments: TranscriptSegment[];
  language?: string;
  confidence: number;
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
  speaker?: string;
  confidence: number;
  words?: WordTimestamp[];
}

export interface WordTimestamp {
  word: string;
  start: number;
  end: number;
  confidence: number;
}

export interface SceneData {
  index: number;
  startTime: number;
  endTime: number;
  duration: number;
  keyFrame?: string;      // path to keyframe image
  type: 'cut' | 'fade' | 'dissolve';
}

export interface SpeakerData {
  id: string;
  name?: string;
  segments: Array<{
    start: number;
    end: number;
    confidence: number;
  }>;
}

export interface AudioLevel {
  timestamp: number;
  level: number;          // dB level
  peak: boolean;
}

export interface ImageData {
  faces?: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    confidence: number;
  }>;
  objects?: Array<{
    label: string;
    confidence: number;
    boundingBox: Rectangle;
  }>;
  text?: string;          // OCR extracted text
}

export interface Rectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Edit {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  timeline: Timeline;     // OTIO format stored as JSON
  version: number;
  locked: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Timeline {
  id: string;
  name: string;
  tracks: Track[];
  globalStartTime: Timecode;
  duration: number;
}

export interface Track {
  name: string;
  kind: 'video' | 'audio';
  clips: Clip[];
}

export interface Clip {
  id: string;
  sourceId: string;              // References MediaFile.id
  sourceType: MediaType;
  sourceRange?: TimeRange;       // Optional for images
  timelineRange: TimeRange;
  effects?: Effect[];
  imageEffects?: ImageEffects;
  metadata?: Record<string, any>;
}

export interface TimeRange {
  startTime: Timecode;
  duration: number;
}

export interface Timecode {
  seconds: number;
  frame?: number;
}

export interface ImageEffects {
  kenBurns?: {
    startRect: Rectangle;
    endRect: Rectangle;
  };
  transition?: TransitionType;
}

export interface Effect {
  id: string;
  type: string;
  parameters: Record<string, any>;
}

export type TransitionType = 'cut' | 'fade' | 'dissolve' | 'wipe' | 'slide';

export interface SavedClip {
  id: string;
  projectId?: string;
  name: string;
  description?: string;
  sourceId: string;
  sourceType: MediaType;
  startTime?: number;
  endTime?: number;
  duration: number;
  transcript?: string;
  tags: string[];
  metadata?: Record<string, any>;
  usageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Job {
  id: string;
  projectId?: string;
  type: JobType;
  status: JobStatus;
  priority: number;
  payload: Record<string, any>;
  progress: number;
  result?: any;
  error?: string;
  retryCount: number;
  maxRetries: number;
  dependsOn?: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
}

export enum JobType {
  IMPORT = 'IMPORT',
  TRANSCRIBE = 'TRANSCRIBE',
  ANALYZE = 'ANALYZE',
  RENDER = 'RENDER',
  PROXY = 'PROXY',
  EXTRACT = 'EXTRACT',
  COMPILE = 'COMPILE'
}

export enum JobStatus {
  QUEUED = 'QUEUED',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  RETRYING = 'RETRYING'
}

export interface RenderJob {
  id: string;
  jobId: string;
  editId: string;
  outputPath?: string;
  preset: {
    name: string;
    resolution: {
      width: number;
      height: number;
    };
    fps: number;
    videoCodec: string;
    videoBitrate: number;
    audioCodec: string;
    audioBitrate: number;
    format: string;
  };
  watermark?: WatermarkConfig;
  frameCount?: number;
  currentFrame: number;
  fps?: number;
  createdAt: Date;
}


export interface WatermarkConfig {
  path: string;
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
  opacity: number;
}

export interface Worker {
  id: string;
  type: string;
  status: WorkerStatus;
  currentJobId?: string;
  cpuUsage?: number;
  memoryUsage?: number;
  lastHeartbeat: Date;
  startedAt: Date;
}

export enum WorkerStatus {
  IDLE = 'IDLE',
  BUSY = 'BUSY',
  OFFLINE = 'OFFLINE',
  ERROR = 'ERROR'
}