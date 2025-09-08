/*
  Warnings:

  - The primary key for the `clip_usages` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `clip_usages` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `clipId` column on the `clip_usages` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `edit_history` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `edit_history` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `edits` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `edits` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `jobs` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `jobs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `projectId` column on the `jobs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `dependsOn` column on the `jobs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `media_files` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `media_files` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `projectId` column on the `media_files` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `projects` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `projects` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `render_jobs` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `render_jobs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `saved_clips` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `saved_clips` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `projectId` column on the `saved_clips` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `transcript_search` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `transcript_search` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The primary key for the `workers` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `workers` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `currentJobId` column on the `workers` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Changed the type of `editId` on the `clip_usages` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `sourceId` on the `clip_usages` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `editId` on the `edit_history` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `projectId` on the `edits` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `jobId` on the `render_jobs` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `editId` on the `render_jobs` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `sourceId` on the `saved_clips` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `clipId` on the `transcript_search` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `mediaId` on the `transcript_search` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- DropForeignKey
ALTER TABLE "public"."clip_usages" DROP CONSTRAINT "clip_usages_clipId_fkey";

-- DropForeignKey
ALTER TABLE "public"."clip_usages" DROP CONSTRAINT "clip_usages_editId_fkey";

-- DropForeignKey
ALTER TABLE "public"."clip_usages" DROP CONSTRAINT "clip_usages_sourceId_fkey";

-- DropForeignKey
ALTER TABLE "public"."edit_history" DROP CONSTRAINT "edit_history_editId_fkey";

-- DropForeignKey
ALTER TABLE "public"."edits" DROP CONSTRAINT "edits_projectId_fkey";

-- DropForeignKey
ALTER TABLE "public"."jobs" DROP CONSTRAINT "jobs_dependsOn_fkey";

-- DropForeignKey
ALTER TABLE "public"."jobs" DROP CONSTRAINT "jobs_projectId_fkey";

-- DropForeignKey
ALTER TABLE "public"."media_files" DROP CONSTRAINT "media_files_projectId_fkey";

-- DropForeignKey
ALTER TABLE "public"."render_jobs" DROP CONSTRAINT "render_jobs_editId_fkey";

-- DropForeignKey
ALTER TABLE "public"."render_jobs" DROP CONSTRAINT "render_jobs_jobId_fkey";

-- DropForeignKey
ALTER TABLE "public"."saved_clips" DROP CONSTRAINT "saved_clips_projectId_fkey";

-- DropForeignKey
ALTER TABLE "public"."saved_clips" DROP CONSTRAINT "saved_clips_sourceId_fkey";

-- AlterTable
ALTER TABLE "public"."clip_usages" DROP CONSTRAINT "clip_usages_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
DROP COLUMN "editId",
ADD COLUMN     "editId" UUID NOT NULL,
DROP COLUMN "clipId",
ADD COLUMN     "clipId" UUID,
DROP COLUMN "sourceId",
ADD COLUMN     "sourceId" UUID NOT NULL,
ADD CONSTRAINT "clip_usages_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "public"."edit_history" DROP CONSTRAINT "edit_history_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
DROP COLUMN "editId",
ADD COLUMN     "editId" UUID NOT NULL,
ADD CONSTRAINT "edit_history_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "public"."edits" DROP CONSTRAINT "edits_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
DROP COLUMN "projectId",
ADD COLUMN     "projectId" UUID NOT NULL,
ADD CONSTRAINT "edits_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "public"."jobs" DROP CONSTRAINT "jobs_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
DROP COLUMN "projectId",
ADD COLUMN     "projectId" UUID,
DROP COLUMN "dependsOn",
ADD COLUMN     "dependsOn" UUID,
ADD CONSTRAINT "jobs_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "public"."media_files" DROP CONSTRAINT "media_files_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
DROP COLUMN "projectId",
ADD COLUMN     "projectId" UUID,
ADD CONSTRAINT "media_files_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "public"."projects" DROP CONSTRAINT "projects_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
ADD CONSTRAINT "projects_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "public"."render_jobs" DROP CONSTRAINT "render_jobs_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
DROP COLUMN "jobId",
ADD COLUMN     "jobId" UUID NOT NULL,
DROP COLUMN "editId",
ADD COLUMN     "editId" UUID NOT NULL,
ADD CONSTRAINT "render_jobs_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "public"."saved_clips" DROP CONSTRAINT "saved_clips_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
DROP COLUMN "projectId",
ADD COLUMN     "projectId" UUID,
DROP COLUMN "sourceId",
ADD COLUMN     "sourceId" UUID NOT NULL,
ADD CONSTRAINT "saved_clips_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "public"."transcript_search" DROP CONSTRAINT "transcript_search_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
DROP COLUMN "clipId",
ADD COLUMN     "clipId" UUID NOT NULL,
DROP COLUMN "mediaId",
ADD COLUMN     "mediaId" UUID NOT NULL,
ADD CONSTRAINT "transcript_search_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "public"."workers" DROP CONSTRAINT "workers_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
DROP COLUMN "currentJobId",
ADD COLUMN     "currentJobId" UUID,
ADD CONSTRAINT "workers_pkey" PRIMARY KEY ("id");

-- CreateIndex
CREATE INDEX "clip_usages_editId_idx" ON "public"."clip_usages"("editId");

-- CreateIndex
CREATE INDEX "clip_usages_clipId_idx" ON "public"."clip_usages"("clipId");

-- CreateIndex
CREATE INDEX "edit_history_editId_idx" ON "public"."edit_history"("editId");

-- CreateIndex
CREATE UNIQUE INDEX "edit_history_editId_version_key" ON "public"."edit_history"("editId", "version");

-- CreateIndex
CREATE INDEX "edits_projectId_idx" ON "public"."edits"("projectId");

-- CreateIndex
CREATE INDEX "jobs_projectId_idx" ON "public"."jobs"("projectId");

-- CreateIndex
CREATE INDEX "media_files_projectId_idx" ON "public"."media_files"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "render_jobs_jobId_key" ON "public"."render_jobs"("jobId");

-- CreateIndex
CREATE INDEX "render_jobs_editId_idx" ON "public"."render_jobs"("editId");

-- CreateIndex
CREATE INDEX "saved_clips_projectId_idx" ON "public"."saved_clips"("projectId");

-- CreateIndex
CREATE INDEX "saved_clips_sourceId_idx" ON "public"."saved_clips"("sourceId");

-- CreateIndex
CREATE INDEX "transcript_search_clipId_idx" ON "public"."transcript_search"("clipId");

-- CreateIndex
CREATE INDEX "transcript_search_mediaId_idx" ON "public"."transcript_search"("mediaId");

-- AddForeignKey
ALTER TABLE "public"."media_files" ADD CONSTRAINT "media_files_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "public"."projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."edits" ADD CONSTRAINT "edits_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "public"."projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."edit_history" ADD CONSTRAINT "edit_history_editId_fkey" FOREIGN KEY ("editId") REFERENCES "public"."edits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."saved_clips" ADD CONSTRAINT "saved_clips_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "public"."projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."saved_clips" ADD CONSTRAINT "saved_clips_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "public"."media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."clip_usages" ADD CONSTRAINT "clip_usages_editId_fkey" FOREIGN KEY ("editId") REFERENCES "public"."edits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."clip_usages" ADD CONSTRAINT "clip_usages_clipId_fkey" FOREIGN KEY ("clipId") REFERENCES "public"."saved_clips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."clip_usages" ADD CONSTRAINT "clip_usages_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "public"."media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."jobs" ADD CONSTRAINT "jobs_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "public"."projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."jobs" ADD CONSTRAINT "jobs_dependsOn_fkey" FOREIGN KEY ("dependsOn") REFERENCES "public"."jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."render_jobs" ADD CONSTRAINT "render_jobs_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "public"."jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."render_jobs" ADD CONSTRAINT "render_jobs_editId_fkey" FOREIGN KEY ("editId") REFERENCES "public"."edits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
