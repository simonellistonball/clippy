-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('VIDEO', 'AUDIO', 'IMAGE');

-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('IMPORT', 'TRANSCRIBE', 'ANALYZE', 'RENDER', 'PROXY', 'EXTRACT', 'COMPILE');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'RETRYING');

-- CreateEnum
CREATE TYPE "WorkerStatus" AS ENUM ('IDLE', 'BUSY', 'OFFLINE', 'ERROR');

-- CreateTable
CREATE TABLE "projects" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "settings" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_files" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "path" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "type" "MediaType" NOT NULL,
    "metadata" JSONB NOT NULL,
    "analysis" JSONB,
    "proxyPath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "media_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "edits" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "timeline" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "edits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "edit_history" (
    "id" TEXT NOT NULL,
    "editId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "timeline" JSONB NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "edit_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_clips" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sourceId" TEXT NOT NULL,
    "sourceType" "MediaType" NOT NULL,
    "startTime" DOUBLE PRECISION,
    "endTime" DOUBLE PRECISION,
    "duration" DOUBLE PRECISION NOT NULL,
    "transcript" TEXT,
    "tags" TEXT[],
    "metadata" JSONB,
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saved_clips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clip_usages" (
    "id" TEXT NOT NULL,
    "editId" TEXT NOT NULL,
    "clipId" TEXT,
    "sourceId" TEXT NOT NULL,
    "trackIndex" INTEGER NOT NULL,
    "position" DOUBLE PRECISION NOT NULL,
    "inPoint" DOUBLE PRECISION NOT NULL,
    "outPoint" DOUBLE PRECISION NOT NULL,
    "effects" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clip_usages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "type" "JobType" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "priority" INTEGER NOT NULL DEFAULT 5,
    "payload" JSONB NOT NULL,
    "progress" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "result" JSONB,
    "error" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "maxRetries" INTEGER NOT NULL DEFAULT 3,
    "dependsOn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "render_jobs" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "editId" TEXT NOT NULL,
    "outputPath" TEXT,
    "preset" JSONB NOT NULL,
    "watermark" JSONB,
    "frameCount" INTEGER,
    "currentFrame" INTEGER NOT NULL DEFAULT 0,
    "fps" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "render_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workers" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" "WorkerStatus" NOT NULL,
    "currentJobId" TEXT,
    "cpuUsage" DOUBLE PRECISION,
    "memoryUsage" DOUBLE PRECISION,
    "lastHeartbeat" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transcript_search" (
    "id" TEXT NOT NULL,
    "clipId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "transcript" TEXT NOT NULL,

    CONSTRAINT "transcript_search_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "projects_updatedAt_idx" ON "projects"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "media_files_hash_key" ON "media_files"("hash");

-- CreateIndex
CREATE INDEX "media_files_projectId_idx" ON "media_files"("projectId");

-- CreateIndex
CREATE INDEX "media_files_type_idx" ON "media_files"("type");

-- CreateIndex
CREATE INDEX "media_files_hash_idx" ON "media_files"("hash");

-- CreateIndex
CREATE INDEX "edits_projectId_idx" ON "edits"("projectId");

-- CreateIndex
CREATE INDEX "edits_updatedAt_idx" ON "edits"("updatedAt");

-- CreateIndex
CREATE INDEX "edit_history_editId_idx" ON "edit_history"("editId");

-- CreateIndex
CREATE UNIQUE INDEX "edit_history_editId_version_key" ON "edit_history"("editId", "version");

-- CreateIndex
CREATE INDEX "saved_clips_projectId_idx" ON "saved_clips"("projectId");

-- CreateIndex
CREATE INDEX "saved_clips_sourceId_idx" ON "saved_clips"("sourceId");

-- CreateIndex
CREATE INDEX "saved_clips_tags_idx" ON "saved_clips"("tags");

-- CreateIndex
CREATE INDEX "clip_usages_editId_idx" ON "clip_usages"("editId");

-- CreateIndex
CREATE INDEX "clip_usages_clipId_idx" ON "clip_usages"("clipId");

-- CreateIndex
CREATE INDEX "jobs_status_priority_idx" ON "jobs"("status", "priority");

-- CreateIndex
CREATE INDEX "jobs_type_idx" ON "jobs"("type");

-- CreateIndex
CREATE INDEX "jobs_projectId_idx" ON "jobs"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "render_jobs_jobId_key" ON "render_jobs"("jobId");

-- CreateIndex
CREATE INDEX "render_jobs_editId_idx" ON "render_jobs"("editId");

-- CreateIndex
CREATE INDEX "workers_status_idx" ON "workers"("status");

-- CreateIndex
CREATE INDEX "workers_type_idx" ON "workers"("type");

-- CreateIndex
CREATE INDEX "transcript_search_clipId_idx" ON "transcript_search"("clipId");

-- CreateIndex
CREATE INDEX "transcript_search_mediaId_idx" ON "transcript_search"("mediaId");

-- AddForeignKey
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edits" ADD CONSTRAINT "edits_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edit_history" ADD CONSTRAINT "edit_history_editId_fkey" FOREIGN KEY ("editId") REFERENCES "edits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_clips" ADD CONSTRAINT "saved_clips_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_clips" ADD CONSTRAINT "saved_clips_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clip_usages" ADD CONSTRAINT "clip_usages_editId_fkey" FOREIGN KEY ("editId") REFERENCES "edits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clip_usages" ADD CONSTRAINT "clip_usages_clipId_fkey" FOREIGN KEY ("clipId") REFERENCES "saved_clips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clip_usages" ADD CONSTRAINT "clip_usages_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_dependsOn_fkey" FOREIGN KEY ("dependsOn") REFERENCES "jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "render_jobs" ADD CONSTRAINT "render_jobs_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "render_jobs" ADD CONSTRAINT "render_jobs_editId_fkey" FOREIGN KEY ("editId") REFERENCES "edits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
