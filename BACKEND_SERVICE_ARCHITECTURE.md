# Clippy Backend Service Architecture

## Overview

A database-agnostic backend service that provides a unified API for both the MCP server and web application, using Prisma ORM for database abstraction.

## Architecture Diagram

```
┌─────────────────────┐        ┌──────────────────────┐
│   MCP Server        │        │   Web Application    │
│  (MCP Protocol)     │        │     (React)          │
└──────────┬──────────┘        └──────────┬───────────┘
           │                              │
           │         REST/GraphQL         │
           ▼                              ▼
┌──────────────────────────────────────────────────────┐
│              Backend API Service                      │
│                  (Node.js)                           │
│  ┌─────────────────────────────────────────────┐   │
│  │          API Layer (Express/Fastify)         │   │
│  └─────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────┐   │
│  │           Business Logic Layer               │   │
│  │  ┌────────┐ ┌────────┐ ┌────────────────┐  │   │
│  │  │Project │ │ Media  │ │     Edit       │  │   │
│  │  │Service │ │Service │ │    Service     │  │   │
│  │  └────────┘ └────────┘ └────────────────┘  │   │
│  │  ┌────────┐ ┌────────┐ ┌────────────────┐  │   │
│  │  │  Job   │ │Render  │ │   Analysis     │  │   │
│  │  │ Queue  │ │Service │ │    Service     │  │   │
│  │  └────────┘ └────────┘ └────────────────┘  │   │
│  └─────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────┐   │
│  │         Data Access Layer (Prisma)           │   │
│  └─────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────┐
│                   Database Layer                      │
│   PostgreSQL | MySQL | SQLite | MongoDB | SQL Server │
└──────────────────────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────┐
│                   File Storage                        │
│         Local FS | S3 | Azure Blob | GCS             │
└──────────────────────────────────────────────────────┘
```

## Technology Stack

### Core Technologies

- **Runtime**: Node.js 22+ with TypeScript
- **API Framework**: Fastify (performance)
- **ORM**: Prisma 6+
- **API Protocol**: REST + GraphQL (optional)
- **Queue**: BullMQ with Redis or Database-backed queue
- **Caching**: Redis or In-memory with database fallback
- **WebSocket**: Socket.io or native WebSocket
- **Validation**: Zod
- **Authentication**: JWT with refresh tokens
- **File Storage**: Abstracted with multiple providers

## Database Schema (Prisma)

```prisma
// prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql" // Can be mysql, sqlite, sqlserver, mongodb
  url      = env("DATABASE_URL")
}

model Project {
  id          String   @id @default(cuid())
  name        String
  description String?
  settings    Json?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  media       MediaFile[]
  edits       Edit[]
  clips       SavedClip[]
  jobs        Job[]

  @@index([updatedAt])
}

model MediaFile {
  id          String   @id @default(cuid())
  projectId   String?
  project     Project? @relation(fields: [projectId], references: [id], onDelete: Cascade)

  path        String
  hash        String   @unique
  type        MediaType
  metadata    Json
  analysis    Json?
  proxyPath   String?

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  clips       SavedClip[]
  clipUsages  ClipUsage[]

  @@index([projectId])
  @@index([type])
  @@index([hash])
}

enum MediaType {
  VIDEO
  AUDIO
  IMAGE
}

model Edit {
  id          String   @id @default(cuid())
  projectId   String
  project     Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)

  name        String
  description String?
  timeline    Json     // OTIO format stored as JSON
  version     Int      @default(1)
  locked      Boolean  @default(false)

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  history     EditHistory[]
  clips       ClipUsage[]
  renders     RenderJob[]

  @@index([projectId])
  @@index([updatedAt])
}

model EditHistory {
  id          String   @id @default(cuid())
  editId      String
  edit        Edit     @relation(fields: [editId], references: [id], onDelete: Cascade)

  version     Int
  timeline    Json
  description String?
  createdAt   DateTime @default(now())

  @@unique([editId, version])
  @@index([editId])
}

model SavedClip {
  id          String   @id @default(cuid())
  projectId   String?
  project     Project? @relation(fields: [projectId], references: [id], onDelete: Cascade)

  name        String
  description String?
  sourceId    String
  source      MediaFile @relation(fields: [sourceId], references: [id])

  sourceType  MediaType
  startTime   Float?
  endTime     Float?
  duration    Float

  transcript  String?
  tags        String[]
  metadata    Json?
  usageCount  Int      @default(0)

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  usages      ClipUsage[]

  @@index([projectId])
  @@index([sourceId])
  @@index([tags])
}

model ClipUsage {
  id          String   @id @default(cuid())
  editId      String
  edit        Edit     @relation(fields: [editId], references: [id], onDelete: Cascade)

  clipId      String?
  clip        SavedClip? @relation(fields: [clipId], references: [id])

  sourceId    String
  source      MediaFile @relation(fields: [sourceId], references: [id])

  trackIndex  Int
  position    Float
  inPoint     Float
  outPoint    Float
  effects     Json?

  createdAt   DateTime @default(now())

  @@index([editId])
  @@index([clipId])
}

model Job {
  id          String   @id @default(cuid())
  projectId   String?
  project     Project? @relation(fields: [projectId], references: [id])

  type        JobType
  status      JobStatus @default(QUEUED)
  priority    Int      @default(5)

  payload     Json
  progress    Float    @default(0)
  result      Json?
  error       String?

  retryCount  Int      @default(0)
  maxRetries  Int      @default(3)

  dependsOn   String?
  dependsOnJob Job?    @relation("JobDependency", fields: [dependsOn], references: [id])
  dependencies Job[]   @relation("JobDependency")

  createdAt   DateTime @default(now())
  startedAt   DateTime?
  completedAt DateTime?

  renderJob   RenderJob?

  @@index([status, priority])
  @@index([type])
  @@index([projectId])
}

enum JobType {
  IMPORT
  TRANSCRIBE
  ANALYZE
  RENDER
  PROXY
  EXTRACT
  COMPILE
}

enum JobStatus {
  QUEUED
  PROCESSING
  COMPLETED
  FAILED
  CANCELLED
  RETRYING
}

model RenderJob {
  id          String   @id @default(cuid())
  jobId       String   @unique
  job         Job      @relation(fields: [jobId], references: [id], onDelete: Cascade)

  editId      String
  edit        Edit     @relation(fields: [editId], references: [id])

  outputPath  String?
  preset      Json
  watermark   Json?

  frameCount  Int?
  currentFrame Int     @default(0)
  fps         Float?

  createdAt   DateTime @default(now())

  @@index([editId])
}

model Worker {
  id          String   @id @default(cuid())
  type        String
  status      WorkerStatus
  currentJobId String?

  cpuUsage    Float?
  memoryUsage Float?

  lastHeartbeat DateTime @default(now())
  startedAt   DateTime @default(now())

  @@index([status])
  @@index([type])
}

enum WorkerStatus {
  IDLE
  BUSY
  OFFLINE
  ERROR
}

// Full-text search support (PostgreSQL specific)
// For other databases, use application-level search or external services
model TranscriptSearch {
  id          String   @id @default(cuid())
  clipId      String
  mediaId     String
  transcript  String   @db.Text

  @@index([clipId])
  @@index([mediaId])
  // PostgreSQL: @@index([transcript], type: GIN)
}
```

## Service Layer Architecture

### Base Service Class

```typescript
// services/base.service.ts
import { PrismaClient } from "@prisma/client";
import { EventEmitter } from "events";

export abstract class BaseService extends EventEmitter {
  constructor(
    protected prisma: PrismaClient,
    protected cache?: CacheService,
    protected storage?: StorageService
  ) {
    super();
  }

  protected async withTransaction<T>(
    fn: (tx: PrismaClient) => Promise<T>
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  protected async invalidateCache(keys: string[]): Promise<void> {
    if (this.cache) {
      await Promise.all(keys.map((key) => this.cache!.delete(key)));
    }
  }

  protected emitUpdate(entity: string, id: string, data: any): void {
    this.emit("update", { entity, id, data });
  }
}
```

### Project Service

```typescript
// services/project.service.ts
export class ProjectService extends BaseService {
  async create(data: CreateProjectDto): Promise<Project> {
    const project = await this.prisma.project.create({
      data: {
        name: data.name,
        description: data.description,
        settings: data.settings || {},
      },
    });

    this.emitUpdate("project", project.id, project);
    return project;
  }

  async list(options?: ListOptions): Promise<PaginatedResult<Project>> {
    const {
      page = 1,
      limit = 20,
      sortBy = "updatedAt",
      order = "desc",
    } = options || {};

    const [items, total] = await Promise.all([
      this.prisma.project.findMany({
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: order },
        include: {
          _count: {
            select: { media: true, edits: true, clips: true },
          },
        },
      }),
      this.prisma.project.count(),
    ]);

    return {
      items,
      total,
      page,
      pages: Math.ceil(total / limit),
    };
  }

  async getWithStats(id: string): Promise<ProjectWithStats> {
    const cacheKey = `project:${id}:stats`;

    const cached = await this.cache?.get<ProjectWithStats>(cacheKey);
    if (cached) return cached;

    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        media: {
          select: {
            id: true,
            type: true,
            metadata: true,
          },
        },
        edits: {
          select: {
            id: true,
            name: true,
            updatedAt: true,
          },
        },
        clips: {
          select: {
            id: true,
            duration: true,
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundError("Project not found");
    }

    const stats = {
      ...project,
      stats: {
        totalMedia: project.media.length,
        totalDuration: this.calculateTotalDuration(project.media),
        totalEdits: project.edits.length,
        totalClips: project.clips.length,
        storageUsed: await this.calculateStorageUsed(project.id),
      },
    };

    await this.cache?.set(cacheKey, stats, 300); // Cache for 5 minutes

    return stats;
  }
}
```

### Media Service

```typescript
// services/media.service.ts
export class MediaService extends BaseService {
  async import(
    filePath: string,
    projectId?: string,
    options?: ImportOptions
  ): Promise<MediaFile> {
    // Calculate file hash for deduplication
    const hash = await this.calculateFileHash(filePath);

    // Check if already imported
    const existing = await this.prisma.mediaFile.findUnique({
      where: { hash },
    });

    if (existing) {
      return existing;
    }

    // Extract metadata using FFmpeg
    const metadata = await this.extractMetadata(filePath);

    // Create database entry
    const media = await this.prisma.mediaFile.create({
      data: {
        projectId,
        path: filePath,
        hash,
        type: this.detectMediaType(filePath),
        metadata,
      },
    });

    // Queue background jobs
    if (options?.generateProxy) {
      await this.queueJob("PROXY", { mediaId: media.id }, 7);
    }

    if (options?.analyze) {
      await this.queueJob("ANALYZE", { mediaId: media.id }, 5);
    }

    this.emitUpdate("media", media.id, media);
    return media;
  }

  async searchTranscripts(
    query: string,
    options?: SearchOptions
  ): Promise<TranscriptSearchResult[]> {
    // Use database-specific full-text search if available
    if (this.prisma.$provider === "postgresql") {
      return this.postgresFullTextSearch(query, options);
    }

    // Fallback to application-level search
    return this.applicationLevelSearch(query, options);
  }

  private async postgresFullTextSearch(
    query: string,
    options?: SearchOptions
  ): Promise<TranscriptSearchResult[]> {
    const results = await this.prisma.$queryRaw`
      SELECT 
        id,
        clip_id as "clipId",
        media_id as "mediaId",
        transcript,
        ts_rank(to_tsvector('english', transcript), plainto_tsquery('english', ${query})) as rank,
        ts_headline('english', transcript, plainto_tsquery('english', ${query})) as highlight
      FROM transcript_search
      WHERE to_tsvector('english', transcript) @@ plainto_tsquery('english', ${query})
      ORDER BY rank DESC
      LIMIT ${options?.limit || 50}
    `;

    return results;
  }
}
```

### Job Queue Service

```typescript
// services/job-queue.service.ts
export class JobQueueService extends BaseService {
  private workers: Map<string, Worker> = new Map();
  private processingInterval?: NodeJS.Timer;

  async start(): Promise<void> {
    // Start processing loop
    this.processingInterval = setInterval(() => {
      this.processQueue();
    }, 1000);

    // Clean up stale jobs
    setInterval(() => {
      this.cleanupStaleJobs();
    }, 60000);
  }

  async enqueue(
    type: JobType,
    payload: any,
    priority: number = 5,
    dependsOn?: string
  ): Promise<string> {
    const job = await this.prisma.job.create({
      data: {
        type,
        payload,
        priority,
        dependsOn,
      },
    });

    this.emitUpdate("job", job.id, job);
    return job.id;
  }

  private async processQueue(): Promise<void> {
    // Get available workers
    const availableWorkers = await this.getAvailableWorkers();

    for (const worker of availableWorkers) {
      // Get next job for this worker type
      const job = await this.getNextJob(worker.type);

      if (job) {
        await this.assignJobToWorker(job, worker);
      }
    }
  }

  private async getNextJob(workerType: string): Promise<Job | null> {
    // Get highest priority job with met dependencies
    const jobs = await this.prisma.job.findMany({
      where: {
        status: "QUEUED",
        type: this.getJobTypesForWorker(workerType),
      },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      take: 10,
    });

    for (const job of jobs) {
      if (await this.areDependenciesMet(job)) {
        return job;
      }
    }

    return null;
  }

  private async areDependenciesMet(job: Job): Promise<boolean> {
    if (!job.dependsOn) return true;

    const dependency = await this.prisma.job.findUnique({
      where: { id: job.dependsOn },
    });

    return dependency?.status === "COMPLETED";
  }
}
```

## API Layer

### REST API Routes

```typescript
// api/routes.ts
export function setupRoutes(app: FastifyInstance, services: Services) {
  // Projects
  app.get("/api/projects", async (req, reply) => {
    const projects = await services.project.list(req.query);
    return reply.send(projects);
  });

  app.post("/api/projects", async (req, reply) => {
    const project = await services.project.create(req.body);
    return reply.status(201).send(project);
  });

  app.get("/api/projects/:id", async (req, reply) => {
    const project = await services.project.getWithStats(req.params.id);
    return reply.send(project);
  });

  // Media
  app.post("/api/media/import", async (req, reply) => {
    const media = await services.media.import(
      req.body.path,
      req.body.projectId,
      req.body.options
    );
    return reply.status(201).send(media);
  });

  app.get("/api/media/search", async (req, reply) => {
    const results = await services.media.searchTranscripts(
      req.query.q,
      req.query
    );
    return reply.send(results);
  });

  // Jobs
  app.get("/api/jobs/:id", async (req, reply) => {
    const job = await services.jobQueue.getJob(req.params.id);
    return reply.send(job);
  });

  app.post("/api/jobs/:id/cancel", async (req, reply) => {
    await services.jobQueue.cancelJob(req.params.id);
    return reply.send({ success: true });
  });

  // WebSocket for real-time updates
  app.get("/api/ws", { websocket: true }, (connection, req) => {
    services.events.on("update", (data) => {
      connection.socket.send(JSON.stringify(data));
    });
  });
}
```

### GraphQL Schema (Optional)

```graphql
# schema.graphql
type Project {
  id: ID!
  name: String!
  description: String
  media: [MediaFile!]!
  edits: [Edit!]!
  clips: [SavedClip!]!
  stats: ProjectStats!
  createdAt: DateTime!
  updatedAt: DateTime!
}

type MediaFile {
  id: ID!
  path: String!
  type: MediaType!
  metadata: JSON!
  analysis: JSON
  transcript: String
  clips: [SavedClip!]!
}

type Edit {
  id: ID!
  name: String!
  timeline: JSON!
  version: Int!
  clips: [ClipUsage!]!
  history: [EditHistory!]!
}

type Job {
  id: ID!
  type: JobType!
  status: JobStatus!
  progress: Float!
  result: JSON
  error: String
}

type Query {
  projects(page: Int, limit: Int): ProjectConnection!
  project(id: ID!): Project
  media(projectId: ID): [MediaFile!]!
  searchTranscripts(query: String!): [TranscriptSearchResult!]!
  job(id: ID!): Job
}

type Mutation {
  createProject(input: CreateProjectInput!): Project!
  importMedia(input: ImportMediaInput!): MediaFile!
  createEdit(input: CreateEditInput!): Edit!
  addClip(input: AddClipInput!): ClipUsage!
  startRender(input: RenderInput!): Job!
}

type Subscription {
  jobProgress(jobId: ID!): Job!
  projectUpdates(projectId: ID!): Project!
}
```

## Storage Abstraction

```typescript
// storage/storage.interface.ts
export interface StorageProvider {
  upload(path: string, buffer: Buffer): Promise<string>;
  download(path: string): Promise<Buffer>;
  stream(path: string): Promise<Readable>;
  delete(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  getUrl(path: string, expires?: number): Promise<string>;
}

// storage/providers/s3.provider.ts
export class S3StorageProvider implements StorageProvider {
  constructor(private s3: AWS.S3, private bucket: string) {}

  async upload(path: string, buffer: Buffer): Promise<string> {
    await this.s3
      .putObject({
        Bucket: this.bucket,
        Key: path,
        Body: buffer,
      })
      .promise();

    return `s3://${this.bucket}/${path}`;
  }

  async getUrl(path: string, expires: number = 3600): Promise<string> {
    return this.s3.getSignedUrl("getObject", {
      Bucket: this.bucket,
      Key: path,
      Expires: expires,
    });
  }
}

// storage/providers/local.provider.ts
export class LocalStorageProvider implements StorageProvider {
  constructor(private basePath: string) {}

  async upload(path: string, buffer: Buffer): Promise<string> {
    const fullPath = join(this.basePath, path);
    await fs.mkdir(dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);
    return `file://${fullPath}`;
  }
}
```

## Configuration

```typescript
// config/database.config.ts
export const databaseConfig = {
  provider: process.env.DB_PROVIDER || "postgresql",
  url: process.env.DATABASE_URL,
  pool: {
    min: 2,
    max: 10,
  },
};

// config/storage.config.ts
export const storageConfig = {
  provider: process.env.STORAGE_PROVIDER || "local",
  local: {
    basePath: process.env.STORAGE_PATH || "./storage",
  },
  s3: {
    bucket: process.env.S3_BUCKET,
    region: process.env.S3_REGION,
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
};

// config/queue.config.ts
export const queueConfig = {
  provider: process.env.QUEUE_PROVIDER || "database",
  redis: {
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT || "6379"),
  },
  workers: {
    transcription: { min: 1, max: 4 },
    analysis: { min: 1, max: 3 },
    render: { min: 0, max: 2 },
  },
};
```

## Deployment Options

### Docker Compose

```yaml
version: "3.8"

services:
  backend:
    build: .
    environment:
      DATABASE_URL: postgresql://user:pass@db:5432/clippy
      REDIS_URL: redis://redis:6379
    ports:
      - "3000:3000"
    depends_on:
      - db
      - redis
    volumes:
      - media:/app/media
      - exports:/app/exports

  db:
    image: postgres:15
    environment:
      POSTGRES_DB: clippy
      POSTGRES_USER: user
      POSTGRES_PASSWORD: pass
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data

  mcp-server:
    build: ./mcp
    depends_on:
      - backend
    environment:
      API_URL: http://backend:3000

  web:
    build: ./web
    ports:
      - "8080:80"
    depends_on:
      - backend

volumes:
  postgres_data:
  redis_data:
  media:
  exports:
```

### Kubernetes

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: clippy-backend
spec:
  replicas: 3
  selector:
    matchLabels:
      app: clippy-backend
  template:
    metadata:
      labels:
        app: clippy-backend
    spec:
      containers:
        - name: backend
          image: clippy/backend:latest
          env:
            - name: DATABASE_URL
              valueFrom:
                secretKeyRef:
                  name: clippy-secrets
                  key: database-url
          ports:
            - containerPort: 3000
          volumeMounts:
            - name: media-storage
              mountPath: /app/media
      volumes:
        - name: media-storage
          persistentVolumeClaim:
            claimName: media-pvc
```

## Migration Strategy

### From SQLite to PostgreSQL

```typescript
// scripts/migrate-database.ts
async function migrateDatabase() {
  const sqlite = new PrismaClient({
    datasources: { db: { url: "file:./clippy.db" } },
  });

  const postgres = new PrismaClient({
    datasources: { db: { url: process.env.POSTGRES_URL } },
  });

  // Migrate projects
  const projects = await sqlite.project.findMany();
  for (const project of projects) {
    await postgres.project.create({ data: project });
  }

  // Migrate media files
  const mediaFiles = await sqlite.mediaFile.findMany();
  for (const media of mediaFiles) {
    await postgres.mediaFile.create({ data: media });
  }

  // Continue for all models...
}
```

## Benefits of This Architecture

1. **Database Agnostic**: Switch between PostgreSQL, MySQL, SQLite, etc. with configuration change
2. **Scalable**: Horizontal scaling of API servers and workers
3. **Maintainable**: Clear separation of concerns
4. **Testable**: Easy to mock services and database
5. **Flexible Storage**: Support for local, S3, Azure, GCS
6. **Type-Safe**: Full TypeScript with Prisma generated types
7. **Observable**: Built-in metrics and logging
8. **Extensible**: Easy to add new services and providers
