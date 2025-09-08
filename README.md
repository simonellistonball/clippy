# Clippy MCP Video Editor

A comprehensive video editing MCP (Model Context Protocol) server with web interface, designed for non-destructive editing and intelligent clip compilation through LLM integration.

## 🚀 Quick Start

```bash
# Start all services (backend, web app, MCP server)
npm run dev

# Open web interface
open http://localhost:5173

# See DEV_GUIDE.md for detailed development instructions
```

**Services:**
- **Web App**: http://localhost:5173 - Visual project management and timeline editor
- **Backend API**: http://localhost:3000 - REST API and WebSocket server  
- **MCP Server**: stdio mode - 28 tools for Claude integration

## 🚀 Features

- **Non-Destructive Editing**: All edits stored as metadata using OpenTimelineIO format
- **Multi-Source Support**: Video, audio, and still images with Ken Burns effects
- **Intelligent Compilation**: AI-powered highlight generation and clip selection
- **Database Agnostic**: PostgreSQL, MySQL, SQLite, or MongoDB support
- **Async Processing**: Background job queue for transcription, analysis, and rendering
- **Real-time Sync**: WebSocket updates between MCP and web interfaces
- **Visual Timeline**: Drag-and-drop web interface for timeline editing

## 🏗️ Architecture

- **Backend API**: Database-agnostic service with Prisma ORM
- **MCP Server**: Protocol implementation for LLM integration
- **Web Application**: React-based visual editor
- **Worker Pool**: Background processing for media operations
- **Shared Types**: TypeScript definitions across all components

## 📋 Prerequisites

- Node.js 20+
- Docker and Docker Compose
- PostgreSQL (or your preferred database)
- FFmpeg for video processing

## 🛠️ Development Setup

### Option 1: Docker Development (Recommended)

```bash
git clone <repository>
cd clippy
./scripts/dev-setup.sh
```

This will:
- Install dependencies
- Build shared package  
- Start PostgreSQL & Redis with Docker
- Setup database schema
- Launch the development environment

### Option 2: Local Development

If you prefer to run PostgreSQL and Redis locally:

```bash
git clone <repository>
cd clippy
./scripts/local-setup.sh
```

Then:
1. Start your local PostgreSQL server
2. Update `packages/backend/.env` with your database URL
3. Run `npm run db:setup` to create the schema
4. Run `npm run backend:dev` to start the API

### Option 3: Manual Setup

```bash
# 1. Install and build
npm install
npm run shared:build  

# 2. Choose your database setup:
# Docker: npm run docker:dev
# Local: start PostgreSQL locally

# 3. Setup database
npm run db:setup

# 4. Start API
npm run backend:dev
```

### 3. Database Management

```bash
# View database in browser
npm run db:studio

# Reset database (destructive)
npm run db:reset

# Create new migration
cd packages/backend && npx prisma migrate dev --name "your-change"
```

### 4. API Testing

The backend API will be available at `http://localhost:3000` with the following endpoints:

- `GET /health` - Health check
- `GET /api/projects` - List projects
- `POST /api/projects` - Create project
- `GET /ws` - WebSocket endpoint

## 📁 Project Structure

```
clippy/
├── packages/
│   ├── backend/           # REST API service
│   │   ├── src/
│   │   │   ├── api/       # Fastify routes and middleware
│   │   │   ├── services/  # Business logic services
│   │   │   ├── config/    # Configuration management
│   │   │   └── storage/   # File storage abstraction
│   │   └── prisma/        # Database schema and migrations
│   ├── shared/            # Shared TypeScript types and schemas
│   ├── mcp-server/        # MCP protocol implementation (TODO)
│   ├── web/              # React web application (TODO)
│   └── workers/          # Background processing workers (TODO)
├── docs/                 # Design documents
└── docker/              # Docker configurations
```

## 🔧 Configuration

Copy the example environment file and adjust settings:

```bash
cp .env.example .env
```

Key configuration options:

- `DATABASE_URL`: Database connection string
- `STORAGE_PROVIDER`: local, s3, azure, or gcs
- `QUEUE_PROVIDER`: database or redis
- `MAX_CONCURRENT_JOBS`: Worker concurrency limit

## 📊 Database Schema

The system uses these main entities:

- **Projects**: Organize media and edits
- **MediaFile**: Video, audio, and image files
- **Edit**: Non-destructive edit timelines (OTIO format)
- **SavedClip**: Reusable clip library
- **Job**: Async processing queue
- **Worker**: Background task processing

## 🚧 Development Status

**Phase 1: Foundation (COMPLETED)**
- ✅ Project structure and tooling
- ✅ Database schema with Prisma
- ✅ Base service architecture
- ✅ REST API with Fastify
- ✅ Docker development environment

**Phase 2: Media Processing (IN PROGRESS)**
- 🔄 FFmpeg integration
- 🔄 Transcription service
- 🔄 Media analysis pipeline

**Phase 3: MCP Server (PLANNED)**
- ⏳ MCP protocol implementation
- ⏳ LLM tool definitions

**Phase 4: Web Interface (PLANNED)**
- ⏳ React application setup
- ⏳ Timeline editor component
- ⏳ Media browser interface

## 🧪 Testing

```bash
# Run all tests
npm test

# Type checking
npm run typecheck

# Linting
npm run lint
```

## 📚 API Documentation

The API follows RESTful conventions with consistent error handling:

- **Success**: Standard HTTP status codes (200, 201, 204)
- **Errors**: Structured error responses with codes and details
- **Validation**: Zod schema validation on all inputs
- **Pagination**: Consistent pagination for list endpoints

Example error response:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": { "field": "Invalid format" }
  }
}
```

## 🔌 WebSocket API

Connect to `/ws` for real-time updates:

```javascript
const ws = new WebSocket('ws://localhost:3000/ws');

// Subscribe to updates
ws.send(JSON.stringify({
  type: 'subscribe',
  topic: 'updates'
}));

// Listen for events
ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log('Update:', data);
};
```

## 📋 Next Steps

1. Implement media processing services (FFmpeg, transcription)
2. Build MCP server with tool definitions
3. Create React web application with timeline editor
4. Add background worker implementations
5. Implement render pipeline

## 🤝 Contributing

1. Follow the established patterns in services and API routes
2. Use TypeScript and Zod validation for all inputs
3. Write tests for new functionality
4. Update documentation for API changes

## 📄 License

[License details to be added]

---

**Built with**: Node.js, TypeScript, Fastify, Prisma, PostgreSQL, React, Docker