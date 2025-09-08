# Clippy MCP Server - Technical Design Document

## Architecture Overview

### Core Principles

- **Non-destructive Editing**: Never modify original media files
- **Reference-based Operations**: Store edit decisions as metadata, not duplicated media
- **Lazy Processing**: Only render/extract media when explicitly requested
- **Open Standards**: Use industry-standard formats for maximum compatibility

## System Architecture

```
┌─────────────────────────────────────────────────────┐
│                   MCP Client (LLM)                  │
└─────────────────────┬───────────────────────────────┘
                      │ MCP Protocol
┌─────────────────────▼──────────────────────────────┐
│                  MCP Server Core                   │
│  ┌─────────────────────────────────────────────┐   │
│  │            Tool Registry & Router           │   │
│  └─────────────────────────────────────────────┘   │
│  ┌──────────┐ ┌──────────┐ ┌──────────────────┐    │
│  │  Media   │ │  Edit    │ │   Compilation    │    │
│  │  Tools   │ │  Tools   │ │     Tools        │    │
│  └──────────┘ └──────────┘ └──────────────────┘    │
└─────────────────────┬─────────────────────────────-┘
┌─────────────────────▼─────────────────────────────┐
│                  Core Services                    │
│  ┌──────────┐ ┌──────────┐ ┌──────────────────┐   │
│  │ Metadata │ │  FFmpeg  │ │   Transcript     │   │
│  │  Manager │ │  Wrapper │ │    Service       │   │
│  └──────────┘ └──────────┘ └──────────────────┘   │
└─────────────────────┬─────────────────────────────┘
┌─────────────────────▼─────────────────────────────┐
│                   Data Layer                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────────────┐   │
│  │  Media   │ │   EDL    │ │    Metadata      │   │
│  │  Files   │ │  Files   │ │     Store        │   │
│  └──────────┘ └──────────┘ └──────────────────┘   │
└───────────────────────────────────────────────────┘
```

## Data Management Strategy

### 1. Media File References

```typescript
interface MediaFile {
  id: string; // UUID for internal reference
  path: string; // Absolute path to original file
  hash: string; // SHA-256 hash for integrity
  metadata: {
    duration: number; // Duration in seconds
    format: string; // Container format (mp4, avi, etc.)
    videoCodec?: string; // Video codec if present
    audioCodec?: string; // Audio codec if present
    resolution?: Resolution; // Video resolution
    fps?: number; // Frames per second
    bitrate: number; // Total bitrate
    size: number; // File size in bytes
    createdAt: Date; // File creation time
    importedAt: Date; // When added to project
  };
  analysis?: {
    transcript?: TranscriptData; // Time-coded transcript
    scenes?: SceneData[]; // Scene detection results
    speakers?: SpeakerData[]; // Speaker diarization
    audioLevels?: AudioLevel[]; // Audio analysis
  };
}
```

### 2. Edit Decision List (EDL) Format

Using OpenTimelineIO (OTIO) - an open-source interchange format:

```typescript
interface EditDecision {
  id: string;
  name: string;
  description?: string;
  timeline: {
    tracks: Track[];
    globalStartTime: Timecode;
    duration: number;
  };
}

interface Track {
  name: string;
  kind: 'video' | 'audio';
  clips: Clip[];
}

interface Clip {
  id: string;
  sourceId: string; // References MediaFile.id
  sourceRange: {
    startTime: Timecode; // In point in source
    duration: number; // Clip duration
  };
  timelineRange: {
    startTime: Timecode; // Position in timeline
    duration: number;
  };
  effects?: Effect[];
  metadata?: Record<string, any>;
}
```

### 3. Metadata Storage

Using SQLite for structured metadata with JSON support:

```sql
-- Media files registry
CREATE TABLE media_files (
    id TEXT PRIMARY KEY,
    path TEXT NOT NULL,
    hash TEXT NOT NULL,
    metadata JSON NOT NULL,
    analysis JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Edit decisions
CREATE TABLE edit_decisions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    timeline JSON NOT NULL,  -- OTIO format
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Clips index for fast searching
CREATE TABLE clips_index (
    id TEXT PRIMARY KEY,
    edit_id TEXT REFERENCES edit_decisions(id),
    source_id TEXT REFERENCES media_files(id),
    start_time REAL,
    end_time REAL,
    transcript TEXT,  -- Extracted text for this clip
    tags JSON,        -- Array of tags
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Full-text search on transcripts
CREATE VIRTUAL TABLE transcript_fts USING fts5(
    clip_id,
    transcript,
    content=clips_index,
    content_rowid=rowid
);
```

## Key Components

### 1. Media Manager Service

```typescript
class MediaManager {
  async importMedia(path: string): Promise<MediaFile>;
  async analyzeMedia(id: string): Promise<void>;
  async getMediaInfo(id: string): Promise<MediaFile>;
  async searchTranscript(query: string): Promise<ClipResult[]>;
}
```

### 2. Edit Decision Manager

```typescript
class EditManager {
  async createEdit(name: string): Promise<EditDecision>;
  async addClip(editId: string, clip: Clip): Promise<void>;
  async saveAsOTIO(editId: string, path: string): Promise<void>;
  async loadFromOTIO(path: string): Promise<EditDecision>;
  async exportToFCPXML(editId: string, path: string): Promise<void>;
  async exportToDaVinciResolve(editId: string, path: string): Promise<void>;
}
```

### 3. Render Engine (Lazy Processing)

```typescript
class RenderEngine {
  async previewClip(clip: Clip, quality: 'low' | 'high'): Promise<Buffer>;
  async renderEdit(editId: string, output: OutputConfig): Promise<void>;
  async extractClip(clip: Clip, outputPath: string): Promise<void>;
}
```

## MCP Tools Specification

### Media Management Tools

1. **media.import**
   - Input: `{ path: string, analyze?: boolean }`
   - Output: `{ mediaId: string, info: MediaFile }`

2. **media.list**
   - Input: `{ filter?: MediaFilter }`
   - Output: `{ media: MediaFile[] }`

3. **media.analyze**
   - Input: `{ mediaId: string, types: AnalysisType[] }`
   - Output: `{ status: 'completed' | 'in-progress', results?: AnalysisResults }`

### Edit Tools

4. **edit.create**
   - Input: `{ name: string, description?: string }`
   - Output: `{ editId: string }`

5. **edit.addClip**
   - Input: `{ editId: string, sourceId: string, inPoint: number, outPoint: number, position?: number }`
   - Output: `{ clipId: string }`

6. **edit.searchClips**
   - Input: `{ query: string, mediaIds?: string[] }`
   - Output: `{ clips: ClipSearchResult[] }`

7. **edit.export**
   - Input: `{ editId: string, format: 'otio' | 'fcpxml' | 'edl' | 'resolve' }`
   - Output: `{ path: string }`

### Compilation Tools

8. **compile.highlights**
   - Input: `{ mediaIds: string[], criteria: HighlightCriteria, maxDuration?: number }`
   - Output: `{ editId: string, clipCount: number }`

9. **compile.byTopic**
   - Input: `{ mediaIds: string[], topics: string[], minRelevance?: number }`
   - Output: `{ editId: string, clips: TopicClip[] }`

### Render Tools

10. **render.preview**
    - Input: `{ editId: string, clipId?: string, format: 'webm' | 'mp4' }`
    - Output: `{ previewUrl: string }`

11. **render.export**
    - Input: `{ editId: string, outputPath: string, preset: RenderPreset }`
    - Output: `{ jobId: string, status: 'queued' | 'processing' | 'completed' }`

## Performance Optimizations

### 1. Proxy Media Generation

- Generate low-res proxies for faster preview
- Store alongside original with `.proxy` suffix
- Use for analysis and preview operations

### 2. Frame-accurate Seeking

- Build keyframe index on import
- Use FFmpeg's fast seek for approximate positioning
- Fine-tune with frame-stepping for accuracy

### 3. Caching Strategy

- Cache analyzed metadata in SQLite
- Cache rendered previews with TTL
- Implement LRU cache for frequently accessed clips

### 4. Parallel Processing

- Use worker threads for CPU-intensive tasks
- Batch FFmpeg operations when possible
- Implement job queue for long-running tasks

## Storage Efficiency

### 1. Reference-based Architecture

- Store only pointers to original media
- EDLs typically < 100KB even for complex edits
- Metadata stored separately from media

### 2. Smart Clip Export

- Use FFmpeg's `-c copy` for lossless extraction when possible
- Only re-encode when effects/transitions are applied
- Support "smart rendering" for mixed codec timelines

### 3. Deduplication

- Detect duplicate imports via file hashing
- Share analysis results for identical content
- Consolidate overlapping clips in compilations

## Integration Points

### 1. FFmpeg Integration

```bash
# Extract clip without re-encoding
ffmpeg -i input.mp4 -ss 00:01:30 -to 00:02:00 -c copy output.mp4

# Generate proxy
ffmpeg -i input.mp4 -vf scale=640:-1 -c:v libx264 -crf 28 proxy.mp4

# Extract audio for transcription
ffmpeg -i input.mp4 -vn -acodec pcm_s16le -ar 16000 audio.wav
```

### 2. Whisper Integration

```typescript
interface TranscriptionService {
  async transcribe(audioPath: string): Promise<{
    segments: Array<{
      start: number;
      end: number;
      text: string;
      confidence: number;
    }>;
  }>;
}
```

### 3. Export Format Support

- **OTIO**: Native format for maximum compatibility
- **FCPXML**: Final Cut Pro X
- **AAF**: Avid Media Composer
- **EDL**: Traditional edit decision list
- **DaVinci Resolve XML**: Resolve timeline format

## Error Handling & Recovery

### 1. Media Validation

- Verify file integrity on import
- Validate codec support
- Check for corruption

### 2. Graceful Degradation

- Fallback to lower quality if resources limited
- Skip unavailable analysis types
- Provide partial results when possible

### 3. Transaction Safety

- Use database transactions for metadata updates
- Implement rollback for failed operations
- Maintain operation log for debugging

## Security Considerations

### 1. Path Validation

- Sanitize all file paths
- Prevent directory traversal
- Validate file extensions

### 2. Resource Limits

- Cap maximum file size
- Limit concurrent operations
- Implement timeouts for long operations

### 3. Access Control

- Validate media file permissions
- Restrict export locations
- Audit all file operations
