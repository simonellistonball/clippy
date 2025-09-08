#!/usr/bin/env tsx
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const index_js_1 = require("../src/generated/prisma-client/index.js");
const projects_js_1 = require("./seeders/projects.js");
const media_files_js_1 = require("./seeders/media-files.js");
const edits_js_1 = require("./seeders/edits.js");
const jobs_js_1 = require("./seeders/jobs.js");
const prisma = new index_js_1.PrismaClient({
    log: ['error', 'warn'],
});
async function enableUuidExtension() {
    console.log('🔧 Enabling UUID extension...');
    try {
        // Try to enable the pgcrypto extension which provides gen_random_uuid()
        await prisma.$executeRaw `CREATE EXTENSION IF NOT EXISTS "pgcrypto"`;
        console.log('  ✅ pgcrypto extension enabled');
        // Also try uuid-ossp as fallback
        await prisma.$executeRaw `CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`;
        console.log('  ✅ uuid-ossp extension enabled');
        // Test if gen_random_uuid() is available
        const result = await prisma.$queryRaw `SELECT gen_random_uuid() as test_uuid`;
        console.log('  ✅ UUID generation test successful');
    }
    catch (error) {
        console.log('  ⚠️  Error with UUID extension:', error);
        throw error;
    }
}
async function clearDatabase() {
    console.log('🧹 Clearing existing data...');
    // Delete in correct order to respect foreign key constraints
    await prisma.job.deleteMany();
    await prisma.clipUsage.deleteMany();
    await prisma.editHistory.deleteMany();
    await prisma.savedClip.deleteMany();
    await prisma.edit.deleteMany();
    await prisma.mediaFile.deleteMany();
    await prisma.project.deleteMany();
    await prisma.worker.deleteMany();
    await prisma.transcriptSearch.deleteMany();
    console.log('  ✅ Database cleared');
}
async function main() {
    try {
        console.log('🌟 Starting database seeding...');
        console.log('=====================================');
        // Enable UUID extension
        await enableUuidExtension();
        // Clear existing data
        await clearDatabase();
        // Seed projects first (they are referenced by other entities)
        console.log('');
        const projects = await (0, projects_js_1.seedProjects)(prisma);
        const projectIds = projects.map(p => p.id);
        // Seed media files (they reference projects)
        console.log('');
        const mediaFiles = await (0, media_files_js_1.seedMediaFiles)(prisma, projectIds);
        const mediaFileIds = mediaFiles.map(m => m.id);
        // Seed edits (they reference projects)
        console.log('');
        const edits = await (0, edits_js_1.seedEdits)(prisma, projectIds);
        const editIds = edits.map(e => e.id);
        // Seed jobs (they reference projects, media files, and edits)
        console.log('');
        const jobs = await (0, jobs_js_1.seedJobs)(prisma, projectIds, mediaFileIds, editIds);
        console.log('');
        console.log('=====================================');
        console.log('🎉 Database seeding completed successfully!');
        console.log('');
        console.log('📊 Summary:');
        console.log(`   • ${projects.length} projects`);
        console.log(`   • ${mediaFiles.length} media files`);
        console.log(`   • ${edits.length} edits`);
        console.log(`   • ${jobs.length} jobs`);
        console.log('');
        console.log('🔍 You can now explore the data using:');
        console.log('   • Prisma Studio: npm run db:studio');
        console.log('   • API endpoints: http://localhost:3000/api/projects');
    }
    catch (error) {
        console.error('❌ Error during seeding:', error);
        throw error;
    }
    finally {
        await prisma.$disconnect();
    }
}
main()
    .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
});
//# sourceMappingURL=seed.js.map