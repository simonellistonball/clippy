# Clippy Development Guide

## Quick Start

### Prerequisites
- Node.js 20+
- npm 10+
- Docker (optional, for containerized development)

### Development Scripts

#### Start All Services Locally
```bash
npm run dev
```
This starts:
- **Backend API** on http://localhost:3000
- **Web Application** on http://localhost:5173  
- **MCP Server** (stdio mode for Claude integration)

#### Start Individual Services
```bash
npm run backend:dev    # Backend API only
npm run web:dev       # Web app only  
npm run mcp:dev       # MCP server only
```

#### Full Development (with workers)
```bash
npm run dev:full
```
Includes background workers for media processing.

### Docker Development
```bash
npm run docker:dev      # Start all services in containers
npm run docker:dev:down # Stop and remove containers
```

Services will be available at:
- **Web App**: http://localhost:5173
- **Backend API**: http://localhost:3000
- **Database**: PostgreSQL on localhost:5432
- **Redis**: localhost:6379

### Database Setup
```bash
npm run db:setup    # Run initial migrations
npm run db:studio   # Open Prisma Studio
npm run db:reset    # Reset database (careful!)
```

## Service Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Web App       │    │   Backend API   │    │   MCP Server    │
│   (React)       │───▶│   (Node.js)     │◀───│   (stdio)       │
│   Port: 5173    │    │   Port: 3000    │    │   Claude Tool   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         │              ┌────────▼────────┐             │
         │              │   PostgreSQL    │             │
         │              │   Port: 5432    │             │
         │              └─────────────────┘             │
         │                       │                       │
         └──────────── WebSocket Updates ────────────────┘
```

## Development Workflow

### 1. Project Management
- Create projects via the web interface
- Projects are stored in PostgreSQL
- Real-time sync between web app and MCP tools

### 2. Media Import
- Import media through web interface or MCP tools
- Files are analyzed automatically (transcription, scene detection)
- Progress updates via WebSocket

### 3. Timeline Editing
- Visual timeline editor in web app
- MCP tools for intelligent clip extraction
- Non-destructive editing with OTIO format

### 4. Integration Testing

#### Test MCP Server
```bash
# In one terminal
npm run backend:dev

# In another terminal  
npm run mcp:dev

# Test with Claude Desktop or MCP client
echo '{"jsonrpc":"2.0","method":"tools/list","id":1}' | node packages/mcp-server/dist/index.js
```

#### Test Web App
1. Start services: `npm run dev`
2. Open http://localhost:5173
3. Create a project
4. Import media files
5. Check real-time updates

### Hot Reloading

All services support hot reloading:
- **Web App**: Vite HMR for instant updates
- **Backend**: tsx watch mode for API changes  
- **MCP Server**: tsx watch for tool updates

## Environment Variables

### Web App (.env)
```bash
VITE_API_URL=http://localhost:3000
VITE_WS_URL=http://localhost:3000
```

### Backend
```bash
DATABASE_URL=postgresql://clippy:clippy@localhost:5432/clippy_dev
REDIS_URL=redis://localhost:6379
```

### MCP Server
```bash
CLIPPY_API_URL=http://localhost:3000
```

## Troubleshooting

### CORS Issues
If you see CORS errors in the browser console:
1. Check that the backend `.env` file has the correct origins:
   ```bash
   CORS_ORIGINS=http://localhost:5173,http://localhost:8080
   ```
2. Restart the backend service after changing CORS settings
3. In development mode, CORS allows all origins by default

### Port Conflicts
- Backend: 3000
- Web: 5173  
- PostgreSQL: 5432
- Redis: 6379

Use `lsof -i :PORT` to check for conflicts.

### Database Issues
```bash
npm run db:reset  # Nuclear option
npm run db:setup  # Rebuild schema
```

### Build Issues
```bash
npm run clean     # Clean all build artifacts
npm install       # Reinstall dependencies
npm run build     # Full rebuild
```

## VS Code Integration

Install recommended extensions:
- Prisma
- Tailwind CSS IntelliSense
- TypeScript Importer
- ESLint
- Prettier

## Production Deployment

See individual package READMEs for production deployment:
- `packages/backend/README.md` - API deployment
- `packages/web/README.md` - Static site deployment
- `packages/mcp-server/README.md` - MCP server setup