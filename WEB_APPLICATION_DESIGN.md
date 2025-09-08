# Clippy Web Application - Design Document

## Overview

A web-based interface that provides visual access to the Clippy MCP server's functionality, allowing users to view, manage, and interact with their video editing projects through a browser.

## Architecture

### Technology Stack

- **Frontend**: React + TypeScript with Vite
- **UI Framework**: Tailwind CSS + shadcn/ui components
- **Video Player**: Video.js or Plyr for cross-browser compatibility
- **State Management**: Zustand
- **Real-time Updates**: Socket.io client
- **API Client**: Tanstack Query

### Backend Integration

- **Express.js API**: RESTful endpoints mirroring MCP tools
- **WebSocket Server**: Real-time updates for render progress, analysis status
- **Static File Server**: Serve media files, proxies, and exports
- **Session Management**: Express sessions with SQLite store

## Core Components

### 1. Project Dashboard

```typescript
interface ProjectDashboard {
  projects: Project[];
  recentEdits: Edit[];
  mediaLibrary: MediaFile[];
  renderQueue: RenderJob[];
}
```

**Features:**

- Grid/list view of projects
- Quick access to recent edits
- Media usage statistics
- Active job monitoring

### 2. Media Browser

```typescript
interface MediaBrowser {
  view: 'grid' | 'list' | 'timeline';
  filters: {
    type: MediaType[];
    duration: Range;
    hasTranscript: boolean;
    tags: string[];
  };
  sortBy: 'name' | 'date' | 'duration' | 'size';
}
```

**Features:**

- Thumbnail previews with hover-to-play
- Metadata display panel
- Batch operations (analyze, tag, delete)
- Search with transcript highlighting
- Drag-and-drop to timeline

### 3. Timeline Editor

```typescript
interface TimelineEditor {
  timeline: Timeline;
  playhead: Timecode;
  zoom: number;
  selectedClips: Clip[];
  tracks: Track[];
}
```

**Features:**

- Multi-track timeline visualization
- Drag-and-drop clip arrangement
- Waveform display for audio
- Thumbnail strip for video
- Real-time preview playback
- Trim handles for in/out points
- Transition overlays
- Ken Burns editor for images

### 4. Video Preview Player

```typescript
interface VideoPlayer {
  source: string;
  currentTime: number;
  duration: number;
  playbackRate: number;
  volume: number;
  quality: 'proxy' | 'original';
  markers: Marker[];
}
```

**Features:**

- Frame-accurate scrubbing
- Keyboard shortcuts (J-K-L editing)
- In/out point marking
- Subtitle/transcript overlay
- Full-screen mode
- Quality switching

### 5. Clip Library Panel

```typescript
interface ClipLibrary {
  savedClips: SavedClip[];
  collections: Collection[];
  tags: Tag[];
  searchQuery: string;
}
```

**Features:**

- Saved clips with thumbnails
- Drag to timeline
- Tag management
- Collections/folders
- Usage statistics
- Quick preview on hover

### 6. Transcript Viewer

```typescript
interface TranscriptViewer {
  segments: TranscriptSegment[];
  speakers: Speaker[];
  searchHighlights: TextRange[];
  syncWithVideo: boolean;
}
```

**Features:**

- Time-synced highlighting
- Click to jump to timecode
- Speaker identification
- Search within transcript
- Export as SRT/VTT
- Edit corrections

### 7. Analysis Dashboard

```typescript
interface AnalysisDashboard {
  mediaId: string;
  transcript: TranscriptData;
  scenes: SceneData[];
  audioLevels: AudioLevel[];
  speakers: SpeakerData[];
}
```

**Features:**

- Scene detection visualization
- Audio waveform with levels
- Speaker timeline
- Sentiment analysis graph
- Topic word cloud
- Silent segment highlighting

### 8. Render Queue Manager

```typescript
interface RenderQueue {
  jobs: RenderJob[];
  presets: RenderPreset[];
  completedExports: Export[];
}
```

**Features:**

- Job progress bars
- Priority reordering
- Preset management
- Preview before render
- Download completed exports
- Batch operations

## User Interface Layout

```
┌─────────────────────────────────────────────────────────────┐
│  Header: Project Name | Save | Undo/Redo | User | Settings  │
├───────────────┬─────────────────────────┬───────────────────┤
│               │                         │                   │
│  Media        │     Video Preview       │   Properties      │
│  Browser      │                         │   Inspector       │
│               │                         │                   │
│  ┌─────────┐  │  ┌───────────────────┐ │  ┌─────────────┐ │
│  │ Folders │  │  │                   │ │  │  Clip Info  │ │
│  │         │  │  │                   │ │  │             │ │
│  │ - Video │  │  │                   │ │  │  Effects    │ │
│  │ - Audio │  │  │                   │ │  │             │ │
│  │ - Images│  │  │                   │ │  │  Metadata   │ │
│  └─────────┘  │  └───────────────────┘ │  └─────────────┘ │
│               │                         │                   │
│  ┌─────────┐  │  Playback Controls     │  ┌─────────────┐ │
│  │  Clips  │  │  [<<][<][▶][>][>>]     │  │ Transcript  │ │
│  │  Library│  │                         │  │             │ │
│  └─────────┘  │                         │  └─────────────┘ │
├───────────────┴─────────────────────────┴───────────────────┤
│                         Timeline                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ V1 [====][  Clip  ][====][Image][=========]         │   │
│  │ V2     [========][    B-roll    ][=======]          │   │
│  │ A1 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~     │   │
│  │ A2         ~~~~~~~~~~~  ~~~~~~~~~~~~~~~             │   │
│  └─────────────────────────────────────────────────────┘   │
├───────────────────────────────────────────────────────────────┤
│  Status Bar: Timeline: 00:05:23 | Clips: 24 | Duration: 10:30│
└─────────────────────────────────────────────────────────────┘
```

## Web API Endpoints

### Project Management

- `GET /api/projects` - List all projects
- `POST /api/projects` - Create new project
- `GET /api/projects/:id` - Get project details
- `PUT /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project

### Media Operations

- `POST /api/media/upload` - Upload media file
- `GET /api/media` - List media files
- `GET /api/media/:id` - Get media details
- `GET /api/media/:id/proxy` - Stream proxy video
- `GET /api/media/:id/thumbnail` - Get thumbnail
- `POST /api/media/:id/analyze` - Start analysis
- `GET /api/media/:id/transcript` - Get transcript

### Edit Management

- `GET /api/edits` - List edits
- `POST /api/edits` - Create edit
- `GET /api/edits/:id` - Get edit timeline
- `PUT /api/edits/:id` - Update edit
- `POST /api/edits/:id/clips` - Add clip
- `DELETE /api/edits/:id/clips/:clipId` - Remove clip
- `GET /api/edits/:id/preview` - Generate preview

### Clip Library

- `GET /api/clips` - List saved clips
- `POST /api/clips` - Save new clip
- `GET /api/clips/:id/thumbnail` - Get clip thumbnail
- `POST /api/edits/:editId/clips/:clipId` - Insert clip

### Rendering

- `POST /api/render` - Start render job
- `GET /api/render/:jobId` - Get job status
- `GET /api/render/:jobId/download` - Download result
- `DELETE /api/render/:jobId` - Cancel job

### WebSocket Events

```typescript
// Client -> Server
interface ClientEvents {
  'subscribe:project': { projectId: string };
  'subscribe:edit': { editId: string };
  'subscribe:render': { jobId: string };
  'timeline:update': { editId: string; changes: any };
}

// Server -> Client
interface ServerEvents {
  'project:updated': { project: Project };
  'media:analyzed': { mediaId: string; results: any };
  'edit:changed': { editId: string; timeline: Timeline };
  'render:progress': { jobId: string; progress: number };
  'render:complete': { jobId: string; outputPath: string };
  'clip:added': { editId: string; clip: Clip };
}
```

## State Synchronization

### Shared State Management

```typescript
class StateSync {
  // SQLite database is source of truth
  private db: Database;

  // In-memory cache for performance
  private cache: Map<string, any>;

  // WebSocket connections for real-time updates
  private connections: Set<WebSocket>;

  // Publish changes to all connected clients
  broadcast(event: string, data: any): void;

  // Handle optimistic updates with rollback
  optimisticUpdate(action: Action): Promise<void>;

  // Conflict resolution for concurrent edits
  resolveConflict(local: Edit, remote: Edit): Edit;
}
```

### Data Flow

1. **MCP Client** makes changes via MCP tools
2. **MCP Server** updates SQLite database
3. **Database triggers** notify Web API
4. **Web API** broadcasts via WebSocket
5. **Web App** updates UI optimistically
6. **Confirmation** or rollback on response

## Security Considerations

### Authentication & Authorization

- JWT tokens for API authentication
- Session management with secure cookies
- Role-based access control (viewer, editor, admin)
- Project-level permissions

### Media Access Control

- Signed URLs for media streaming
- Time-limited preview tokens
- CORS configuration for media servers
- Rate limiting on API endpoints

### Data Protection

- HTTPS for all connections
- Encrypted WebSocket connections
- Sanitize file paths and user input
- Validate media file uploads

## Performance Optimizations

### Frontend

- Lazy loading for media thumbnails
- Virtual scrolling for large lists
- Web Workers for timeline rendering
- IndexedDB for offline caching
- Service Worker for asset caching

### Backend

- Proxy video streaming for large files
- Thumbnail generation and caching
- Database query optimization
- Connection pooling
- CDN for static assets

### Media Handling

- Adaptive bitrate streaming
- Progressive video loading
- Image lazy loading with intersection observer
- WebP thumbnails with JPEG fallback
- Browser-native video codecs

## Responsive Design

### Breakpoints

- Mobile: < 640px (simplified viewer)
- Tablet: 640px - 1024px (single column)
- Desktop: > 1024px (full interface)

### Mobile Features

- Touch-friendly timeline controls
- Swipe gestures for navigation
- Simplified preview player
- Collapsible panels
- Portrait/landscape optimization

## Accessibility

### WCAG 2.1 Compliance

- Keyboard navigation throughout
- Screen reader announcements
- High contrast mode
- Focus indicators
- Alternative text for media

### Video Accessibility

- Closed captions support
- Audio descriptions track
- Keyboard shortcuts documentation
- Playback speed controls

## Development Workflow

### File Structure

```
web/
├── src/
│   ├── components/
│   │   ├── Timeline/
│   │   ├── MediaBrowser/
│   │   ├── VideoPlayer/
│   │   └── ClipLibrary/
│   ├── hooks/
│   ├── services/
│   ├── store/
│   ├── types/
│   └── utils/
├── public/
├── server/
│   ├── api/
│   ├── websocket/
│   └── middleware/
└── package.json
```

### Build & Deployment

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "server": "node server/index.js",
    "start": "concurrently \"npm run server\" \"npm run dev\""
  }
}
```

## Integration with MCP Server

### Shared Database Access

- Both MCP server and web app access same SQLite database
- File locking for concurrent access
- WAL mode for better concurrency

### File System Coordination

- Shared media directory structure
- Consistent file naming conventions
- Atomic file operations

### Process Communication

- Optional IPC for same-machine deployment
- REST API fallback for distributed setup
- Event bus for state synchronization
