# Clippy MCP Server

Model Context Protocol (MCP) server for Clippy, enabling LLMs to perform intelligent video editing operations.

## Overview

This MCP server provides comprehensive video editing capabilities including:

- **Project Management**: Create and manage video editing projects
- **Media Import**: Support for video, audio, and image files
- **Intelligent Editing**: AI-powered clip extraction and compilation
- **Timeline Operations**: Add, remove, and arrange clips on timelines
- **Content Analysis**: Transcription, scene detection, and summarization
- **Rendering**: Preview and export functionality
- **Clip Library**: Save and reuse clips across projects

## Installation

From the project root:

```bash
npm install
npm run build --workspace=packages/mcp-server
```

## Usage

### As a CLI Tool

```bash
# Start the MCP server
npm run dev --workspace=packages/mcp-server

# Or run the built version
node packages/mcp-server/dist/index.js
```

### With Claude Desktop

Add to your Claude Desktop MCP configuration:

```json
{
  "mcpServers": {
    "clippy": {
      "command": "node",
      "args": ["/path/to/clippy/packages/mcp-server/dist/index.js"],
      "env": {
        "CLIPPY_API_URL": "http://localhost:3000"
      }
    }
  }
}
```

### With Other MCP Clients

The server uses stdio transport and follows the MCP specification. Connect using any MCP-compatible client.

## Configuration

Create a `.env` file (see `.env.example`):

```bash
CLIPPY_API_URL=http://localhost:3000
```

## Available Tools

### Project Management
- `project.create` - Create new project
- `project.list` - List all projects
- `project.open` - Open project for editing

### Media Management
- `media.import` - Import video/audio/image files
- `media.list` - List imported media
- `media.analyze` - Analyze media content
- `media.delete` - Remove media files

### Edit Operations
- `edit.create` - Create new edit timeline
- `edit.list` - List all edits
- `edit.addClip` - Add clip to timeline
- `edit.removeClip` - Remove clip from timeline
- `edit.searchClips` - Search clips by content
- `edit.export` - Export timeline to formats

### Clip Library
- `clips.save` - Save clip to library
- `clips.list` - List saved clips
- `clips.insertFromLibrary` - Insert saved clip

### Intelligent Compilation
- `compile.highlights` - Auto-create highlight reel
- `compile.byTopic` - Compile clips by topic
- `compile.removeSilence` - Remove silent segments

### Rendering
- `render.preview` - Generate preview
- `render.export` - Export final video

### Analysis
- `analysis.transcript` - Get/search transcripts
- `analysis.scenes` - Scene detection results
- `analysis.summary` - AI content summary

### Job Management
- `job.status` - Check job progress
- `job.cancel` - Cancel running job

## Examples

### Basic Workflow

```javascript
// 1. Create a project
await mcp.call("project.create", {
  name: "My Interview Highlights",
  description: "Creating highlights from Joe Rogan podcast"
});

// 2. Import media
await mcp.call("media.import", {
  path: "/path/to/interview.mp4",
  analyze: true,
  generateProxy: true
});

// 3. Create highlight reel
await mcp.call("compile.highlights", {
  mediaIds: ["media-id"],
  criteria: {
    sentiment: "positive",
    energy: "high",
    keywords: ["AI", "technology", "future"]
  },
  maxDuration: 300
});

// 4. Export timeline
await mcp.call("render.export", {
  editId: "edit-id",
  outputPath: "/path/to/output.mp4",
  preset: {
    name: "youtube",
    format: "mp4"
  }
});
```

### Content Search

```javascript
// Search for specific topics
await mcp.call("edit.searchClips", {
  query: "artificial intelligence",
  minDuration: 10,
  maxDuration: 60
});

// Get transcript segments
await mcp.call("analysis.transcript", {
  mediaId: "media-id",
  search: "machine learning",
  startTime: 300,
  endTime: 600
});
```

## Backend Integration

This MCP server communicates with the Clippy backend service via REST API. Ensure the backend is running before starting the MCP server.

Backend features used:
- Database for persistent storage
- FFmpeg integration for media processing
- Job queue for long-running operations
- WebSocket for real-time updates

## Error Handling

All tools include comprehensive error handling:
- Input validation using Zod schemas
- API error mapping to MCP error codes
- Detailed error messages for debugging

## Development

```bash
# Watch mode for development
npm run dev --workspace=packages/mcp-server

# Type checking
npm run typecheck --workspace=packages/mcp-server

# Run tests
npm run test --workspace=packages/mcp-server
```

## Architecture

```
┌─────────────────┐     ┌─────────────────┐
│   MCP Client    │────▶│  MCP Server     │
│   (Claude)      │     │  (This Package) │
└─────────────────┘     └────────┬────────┘
                                 │ HTTP/REST
                        ┌────────▼────────┐
                        │ Clippy Backend  │
                        │   Service       │
                        └─────────────────┘
```

The MCP server acts as a bridge between MCP clients and the Clippy backend service, translating MCP tool calls into appropriate API requests.

## Contributing

1. Follow TypeScript best practices
2. Add proper error handling
3. Include input validation
4. Update documentation
5. Add tests for new tools