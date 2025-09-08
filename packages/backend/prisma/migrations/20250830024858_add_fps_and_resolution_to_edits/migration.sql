-- AlterTable
ALTER TABLE "public"."edits" ADD COLUMN     "fps" DOUBLE PRECISION DEFAULT 30,
ADD COLUMN     "resolution" JSONB;
