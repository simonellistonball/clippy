# Clippy MCP Server - API Specification

## MCP Tools API

### Project Management

#### `project.create`
Create a new project for organizing edits and clips.

**Input Schema:**
```json
{
  "name": "string",            // Required: Project name
  "description": "string"      // Optional: Project description
}
```

**Output Schema:**
```json
{
  "projectId": "string",
  "name": "string",
  "createdAt": "string"
}
```

#### `project.list`
List all available projects.

**Output Schema:**
```json
{
  "projects": [
    {
      "id": "string",
      "name": "string",
      "description": "string",
      "editCount": "number",
      "clipCount": "number",
      "lastAccessed": "string"
    }
  ]
}
```

#### `project.open`
Open a project for the current session.

**Input Schema:**
```json
{
  "projectId": "string"
}
```

### Media Management

#### `media.import`
Import a media file into the system for processing. Supports video, audio, and still images.

**Input Schema:**
```json
{
  "path": "string",           // Required: Absolute path to media file
  "type": "string",           // Optional: Override detected type ('video'|'audio'|'image')
  "analyze": "boolean",        // Optional: Auto-analyze on import (default: false)
  "generateProxy": "boolean",  // Optional: Create low-res proxy (default: true for video)
  "projectId": "string"       // Optional: Associate with project
```

**Output Schema:**
```json
{
  "mediaId": "string",
  "info": {
    "id": "string",
    "path": "string",
    "hash": "string",
    "metadata": {
      "duration": "number",
      "format": "string",
      "videoCodec": "string",
      "audioCodec": "string",
      "resolution": {
        "width": "number",
        "height": "number"
      },
      "fps": "number",
      "bitrate": "number",
      "size": "number"
    }
  }
}
```

#### `media.list`
List all imported media files with optional filtering.

**Input Schema:**
```json
{
  "filter": {
    "format": "string",        // Optional: Filter by format (mp4, avi, etc.)
    "minDuration": "number",   // Optional: Minimum duration in seconds
    "maxDuration": "number",   // Optional: Maximum duration in seconds
    "hasTranscript": "boolean" // Optional: Only media with transcripts
  }
}
```

**Output Schema:**
```json
{
  "media": [
    {
      "id": "string",
      "path": "string",
      "metadata": "object",
      "analysisStatus": {
        "transcript": "pending|processing|completed|failed",
        "scenes": "pending|processing|completed|failed",
        "speakers": "pending|processing|completed|failed"
      }
    }
  ]
}
```

#### `media.analyze`
Perform analysis on imported media.

**Input Schema:**
```json
{
  "mediaId": "string",         // Required: Media file ID
  "types": [                   // Required: Analysis types to perform
    "transcript",              // Speech-to-text transcription
    "scenes",                  // Scene change detection
    "speakers",                // Speaker diarization
    "audio_levels",            // Audio level analysis
    "silence_detection"        // Detect silent segments
  ]
}
```

**Output Schema:**
```json
{
  "jobId": "string",
  "status": "queued|processing|completed|failed",
  "progress": "number",        // 0-100 percentage
  "results": {
    "transcript": {...},
    "scenes": [...],
    "speakers": [...],
    "audioLevels": [...],
    "silentSegments": [...]
  }
}
```

#### `media.delete`
Remove media file from the system (does not delete original file).

**Input Schema:**
```json
{
  "mediaId": "string",
  "deleteProxy": "boolean"     // Also delete proxy files (default: true)
}
```

### Edit Operations

#### `edit.list`
List all edits in the current project.

**Input Schema:**
```json
{
  "projectId": "string",       // Optional: Filter by project
  "includeVersions": "boolean" // Optional: Include version history
}
```

**Output Schema:**
```json
{
  "edits": [
    {
      "id": "string",
      "name": "string",
      "projectId": "string",
      "duration": "number",
      "clipCount": "number",
      "version": "number",
      "locked": "boolean",
      "updatedAt": "string"
    }
  ]
}
```

#### `edit.open`
Open an existing edit for modification.

**Input Schema:**
```json
{
  "editId": "string",
  "version": "number"          // Optional: Open specific version
}
```

#### `edit.save`
Save current edit state (creates version).

**Input Schema:**
```json
{
  "editId": "string",
  "description": "string"      // Optional: Version description
}
```

#### `edit.create`
Create a new edit timeline.

**Input Schema:**
```json
{
  "name": "string",            // Required: Edit name
  "description": "string",     // Optional: Description
  "fps": "number",            // Optional: Timeline FPS (default: 30)
  "resolution": {             // Optional: Output resolution
    "width": "number",
    "height": "number"
  }
}
```

**Output Schema:**
```json
{
  "editId": "string",
  "timeline": {
    "id": "string",
    "name": "string",
    "duration": "number",
    "tracks": []
  }
}
```

#### `edit.addClip`
Add a clip to an edit timeline. Supports video, audio, and still images.

**Input Schema:**
```json
{
  "editId": "string",          // Required: Edit timeline ID
  "sourceId": "string",        // Required: Source media ID
  "sourceType": "string",      // Optional: 'video'|'audio'|'image' (auto-detected)
  "inPoint": "number",         // Required for video/audio: Start time in source (seconds)
  "outPoint": "number",        // Required for video/audio: End time in source (seconds)
  "duration": "number",        // Required for images: Display duration (seconds)
  "trackIndex": "number",      // Optional: Track index (default: 0)
  "position": "number",        // Optional: Timeline position (default: append)
  "kenBurns": {                // Optional: For images only
    "startRect": {
      "x": "number",
      "y": "number",
      "width": "number",
      "height": "number"
    },
    "endRect": {
      "x": "number",
      "y": "number",
      "width": "number",
      "height": "number"
    }
  },
  "transitions": {
    "in": {
      "type": "cut|fade|dissolve|wipe|slide",
      "duration": "number"
    },
    "out": {
      "type": "cut|fade|dissolve|wipe|slide",
      "duration": "number"
    }
  }
}
```

**Output Schema:**
```json
{
  "clipId": "string",
  "timeline": {
    "duration": "number",
    "clipCount": "number"
  }
}
```

#### `edit.removeClip`
Remove a clip from the timeline.

**Input Schema:**
```json
{
  "editId": "string",
  "clipId": "string",
  "ripple": "boolean"          // Close gap left by clip (default: true)
}
```

#### `edit.searchClips`
Search for clips based on transcript or metadata.

**Input Schema:**
```json
{
  "query": "string",           // Required: Search query
  "mediaIds": ["string"],      // Optional: Limit to specific media
  "minDuration": "number",     // Optional: Minimum clip duration
  "maxDuration": "number",     // Optional: Maximum clip duration
  "speakerId": "string",       // Optional: Filter by speaker
  "limit": "number"            // Optional: Max results (default: 50)
}
```

**Output Schema:**
```json
{
  "clips": [
    {
      "mediaId": "string",
      "start": "number",
      "end": "number",
      "transcript": "string",
      "confidence": "number",
      "speakers": ["string"],
      "context": {
        "before": "string",
        "after": "string"
      }
    }
  ]
}
```

#### `edit.export`
Export edit timeline to various formats.

**Input Schema:**
```json
{
  "editId": "string",
  "format": "otio|fcpxml|edl|resolve|premiere",
  "outputPath": "string"       // Optional: Custom output path
}
```

**Output Schema:**
```json
{
  "path": "string",
  "format": "string",
  "size": "number"
}
```

### Clip Library

#### `clips.save`
Save a clip to the reusable clips library.

**Input Schema:**
```json
{
  "name": "string",            // Required: Clip name
  "description": "string",     // Optional: Description
  "sourceId": "string",        // Required: Source media ID
  "inPoint": "number",         // Required for video/audio
  "outPoint": "number",        // Required for video/audio
  "duration": "number",        // Required for images
  "tags": ["string"],          // Optional: Tags for organization
  "projectId": "string"        // Optional: Associate with project
}
```

#### `clips.list`
List saved clips from the library.

**Input Schema:**
```json
{
  "projectId": "string",       // Optional: Filter by project
  "tags": ["string"],          // Optional: Filter by tags
  "sourceType": "string"       // Optional: Filter by type
}
```

**Output Schema:**
```json
{
  "clips": [
    {
      "id": "string",
      "name": "string",
      "sourceId": "string",
      "sourceType": "string",
      "duration": "number",
      "tags": ["string"],
      "usageCount": "number",
      "createdAt": "string"
    }
  ]
}
```

#### `clips.insertFromLibrary`
Insert a saved clip into an edit.

**Input Schema:**
```json
{
  "editId": "string",
  "clipId": "string",
  "position": "number",        // Optional: Timeline position
  "trackIndex": "number"       // Optional: Track index
}
```

### Intelligent Compilation

#### `compile.highlights`
Automatically create a highlight reel based on criteria.

**Input Schema:**
```json
{
  "mediaIds": ["string"],      // Required: Source media files
  "criteria": {
    "sentiment": "positive|negative|neutral|mixed",
    "energy": "high|medium|low",
    "keywords": ["string"],
    "minClipDuration": "number",
    "maxClipDuration": "number",
    "speakerBalance": "boolean" // Try to include all speakers equally
  },
  "maxDuration": "number",     // Optional: Max total duration
  "transitions": "string"      // Optional: Transition style
}
```

**Output Schema:**
```json
{
  "editId": "string",
  "clipCount": "number",
  "totalDuration": "number",
  "clips": [
    {
      "mediaId": "string",
      "start": "number",
      "end": "number",
      "score": "number",
      "reason": "string"
    }
  ]
}
```

#### `compile.byTopic`
Create compilation of clips related to specific topics.

**Input Schema:**
```json
{
  "mediaIds": ["string"],
  "topics": ["string"],        // Topics to search for
  "minRelevance": "number",    // 0-1 relevance threshold
  "groupByTopic": "boolean",   // Group clips by topic
  "includContext": "number"    // Seconds of context before/after
}
```

#### `compile.removesilence`
Create edit with silence removed.

**Input Schema:**
```json
{
  "mediaId": "string",
  "silenceThreshold": "number", // dB threshold for silence
  "minSilenceDuration": "number", // Minimum silence duration to remove
  "padding": "number"           // Padding around speech (seconds)
}
```

### Rendering

#### `render.preview`
Generate a preview of edit or clip.

**Input Schema:**
```json
{
  "editId": "string",          // Required if no clipId
  "clipId": "string",          // Required if no editId
  "quality": "low|medium|high",
  "format": "webm|mp4",
  "maxDuration": "number"      // Limit preview duration
}
```

**Output Schema:**
```json
{
  "previewUrl": "string",      // Local file URL
  "duration": "number",
  "size": "number",
  "expires": "string"          // ISO timestamp when preview expires
}
```

#### `render.export`
Render final output of edit timeline.

**Input Schema:**
```json
{
  "editId": "string",
  "outputPath": "string",
  "preset": {
    "name": "youtube|instagram|tiktok|custom",
    "resolution": {
      "width": "number",
      "height": "number"
    },
    "fps": "number",
    "videoCodec": "string",
    "videoBitrate": "number",
    "audioCodec": "string",
    "audioBitrate": "number",
    "format": "mp4|mov|webm|avi"
  },
  "watermark": {
    "path": "string",
    "position": "top-left|top-right|bottom-left|bottom-right|center",
    "opacity": "number"
  }
}
```

**Output Schema:**
```json
{
  "jobId": "string",
  "status": "queued|processing|completed|failed",
  "progress": "number",
  "outputPath": "string",
  "renderTime": "number",      // Seconds taken to render
  "fileSize": "number"
}
```

### Analysis & Information

#### `analysis.transcript`
Get or search transcript for media.

**Input Schema:**
```json
{
  "mediaId": "string",
  "search": "string",          // Optional: Search within transcript
  "speakerId": "string",       // Optional: Filter by speaker
  "startTime": "number",       // Optional: Time range start
  "endTime": "number"          // Optional: Time range end
}
```

**Output Schema:**
```json
{
  "segments": [
    {
      "start": "number",
      "end": "number",
      "text": "string",
      "speaker": "string",
      "confidence": "number",
      "words": [
        {
          "word": "string",
          "start": "number",
          "end": "number",
          "confidence": "number"
        }
      ]
    }
  ]
}
```

#### `analysis.scenes`
Get scene detection results.

**Input Schema:**
```json
{
  "mediaId": "string",
  "threshold": "number"        // Optional: Scene change threshold
}
```

**Output Schema:**
```json
{
  "scenes": [
    {
      "index": "number",
      "startTime": "number",
      "endTime": "number",
      "duration": "number",
      "keyFrame": "string",      // Path to keyframe image
      "type": "cut|fade|dissolve"
    }
  ]
}
```

#### `analysis.summary`
Generate AI summary of media content.

**Input Schema:**
```json
{
  "mediaId": "string",
  "style": "brief|detailed|bullet-points|chapters",
  "maxLength": "number",       // Maximum words/characters
  "focusTopics": ["string"]    // Optional: Topics to emphasize
}
```

### Job Management

#### `job.status`
Check status of long-running jobs.

**Input Schema:**
```json
{
  "jobId": "string"
}
```

**Output Schema:**
```json
{
  "jobId": "string",
  "type": "analysis|render|compilation",
  "status": "queued|processing|completed|failed",
  "progress": "number",
  "startedAt": "string",
  "completedAt": "string",
  "error": "string",
  "result": "object"
}
```

#### `job.cancel`
Cancel a running job.

**Input Schema:**
```json
{
  "jobId": "string"
}
```

## Error Responses

All tools follow consistent error response format:

```json
{
  "error": {
    "code": "string",
    "message": "string",
    "details": "object"
  }
}
```

### Error Codes
- `INVALID_INPUT`: Invalid input parameters
- `MEDIA_NOT_FOUND`: Media file not found
- `EDIT_NOT_FOUND`: Edit timeline not found
- `UNSUPPORTED_FORMAT`: Media format not supported
- `PROCESSING_ERROR`: Error during processing
- `RESOURCE_LIMIT`: Resource limit exceeded
- `PERMISSION_DENIED`: No permission to access file
- `CODEC_ERROR`: Codec not supported
- `STORAGE_ERROR`: Storage operation failed
- `NETWORK_ERROR`: Network operation failed

## Resource Limits

- Maximum file size: 10GB
- Maximum concurrent jobs: 5
- Maximum clips per edit: 1000
- Maximum preview duration: 60 seconds
- Cache retention: 24 hours
- Maximum search results: 100

## Supported Formats

### Video Containers
- MP4, MOV, AVI, MKV, WEBM, FLV, WMV, MPG, M4V

### Video Codecs
- H.264/AVC, H.265/HEVC, VP8, VP9, AV1, ProRes, DNxHD

### Audio Formats
- MP3, WAV, AAC, FLAC, OGG, M4A, WMA

### Audio Codecs
- AAC, MP3, PCM, FLAC, Vorbis, Opus

### Export Formats
- OTIO (OpenTimelineIO)
- FCPXML (Final Cut Pro X)
- EDL (Edit Decision List)
- AAF (Advanced Authoring Format)
- XML (DaVinci Resolve)
- PRPROJ (Adobe Premiere)