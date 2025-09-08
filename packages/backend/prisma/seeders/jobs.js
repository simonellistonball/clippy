"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedJobs = seedJobs;
const index_js_1 = require("../../src/generated/prisma-client/index.js");
async function seedJobs(prisma, projectIds, mediaFileIds, editIds) {
    console.log('🌱 Seeding jobs...');
    const jobs = [
        // Import jobs
        {
            projectId: projectIds[0],
            type: index_js_1.JobType.IMPORT,
            status: index_js_1.JobStatus.COMPLETED,
            priority: 5,
            payload: {
                filePath: '/media/demo/intro-video.mp4',
                generateProxy: true,
                analyze: true,
            },
            progress: 100,
            result: {
                mediaFileId: mediaFileIds[0],
                proxyGenerated: true,
                analysisCompleted: true,
                duration: 120.5,
            },
            retryCount: 0,
            maxRetries: 3,
            startedAt: new Date(Date.now() - 3600000), // 1 hour ago
            completedAt: new Date(Date.now() - 3300000), // 55 minutes ago
        },
        {
            projectId: projectIds[1],
            type: index_js_1.JobType.IMPORT,
            status: index_js_1.JobStatus.COMPLETED,
            priority: 5,
            payload: {
                filePath: '/media/marketing/product-showcase.mp4',
                generateProxy: true,
                analyze: true,
            },
            progress: 100,
            result: {
                mediaFileId: mediaFileIds[1],
                proxyGenerated: true,
                analysisCompleted: true,
                duration: 180.0,
            },
            retryCount: 0,
            maxRetries: 3,
            startedAt: new Date(Date.now() - 7200000), // 2 hours ago
            completedAt: new Date(Date.now() - 6900000), // 1h 55m ago
        },
        // Transcription jobs
        {
            projectId: projectIds[0],
            type: index_js_1.JobType.TRANSCRIBE,
            status: index_js_1.JobStatus.COMPLETED,
            priority: 3,
            payload: {
                mediaFileId: mediaFileIds[0],
                language: 'en-US',
                model: 'whisper-large-v2',
            },
            progress: 100,
            result: {
                transcript: 'Welcome to our demo video. This showcases the capabilities of our video editing platform.',
                confidence: 0.92,
                segments: [
                    { start: 0.0, end: 3.5, text: 'Welcome to our demo video.' },
                    { start: 3.5, end: 8.2, text: 'This showcases the capabilities of our video editing platform.' },
                ],
            },
            retryCount: 0,
            maxRetries: 3,
            startedAt: new Date(Date.now() - 3000000), // 50 minutes ago
            completedAt: new Date(Date.now() - 2700000), // 45 minutes ago
        },
        {
            projectId: projectIds[1],
            type: index_js_1.JobType.TRANSCRIBE,
            status: index_js_1.JobStatus.PROCESSING,
            priority: 3,
            payload: {
                mediaFileId: mediaFileIds[3],
                language: 'en-US',
                model: 'whisper-large-v2',
            },
            progress: 65,
            retryCount: 0,
            maxRetries: 3,
            startedAt: new Date(Date.now() - 900000), // 15 minutes ago
        },
        // Analysis jobs
        {
            projectId: projectIds[0],
            type: index_js_1.JobType.ANALYZE,
            status: index_js_1.JobStatus.COMPLETED,
            priority: 2,
            payload: {
                mediaFileId: mediaFileIds[0],
                analysisTypes: ['scene_detection', 'object_detection', 'audio_analysis'],
            },
            progress: 100,
            result: {
                scenes: [
                    { startTime: 0, endTime: 30, description: 'Opening sequence' },
                    { startTime: 30, endTime: 90, description: 'Main content' },
                    { startTime: 90, endTime: 120.5, description: 'Closing credits' },
                ],
                objects: ['person', 'laptop', 'office'],
                audioAnalysis: {
                    loudness: -16.2,
                    dynamicRange: 12.5,
                    spectralCentroid: 2400,
                },
            },
            retryCount: 0,
            maxRetries: 3,
            startedAt: new Date(Date.now() - 2400000), // 40 minutes ago
            completedAt: new Date(Date.now() - 1800000), // 30 minutes ago
        },
        {
            projectId: projectIds[4],
            type: index_js_1.JobType.ANALYZE,
            status: index_js_1.JobStatus.FAILED,
            priority: 2,
            payload: {
                mediaFileId: mediaFileIds[5],
                analysisTypes: ['scene_detection', 'stabilization'],
            },
            progress: 45,
            error: 'Analysis failed: GPU memory insufficient for 4K video processing',
            retryCount: 2,
            maxRetries: 3,
            startedAt: new Date(Date.now() - 600000), // 10 minutes ago
        },
        // Render jobs
        {
            projectId: projectIds[0],
            type: index_js_1.JobType.RENDER,
            status: index_js_1.JobStatus.QUEUED,
            priority: 1,
            payload: {
                editId: editIds[0],
                preset: {
                    format: 'mp4',
                    codec: 'h264',
                    resolution: '1920x1080',
                    frameRate: 30,
                    bitrate: 5000,
                    audioCodec: 'aac',
                    audioBitrate: 128,
                },
                outputPath: '/exports/demo-video-final.mp4',
            },
            progress: 0,
            retryCount: 0,
            maxRetries: 3,
        },
        {
            projectId: projectIds[1],
            type: index_js_1.JobType.RENDER,
            status: index_js_1.JobStatus.PROCESSING,
            priority: 1,
            payload: {
                editId: editIds[1],
                preset: {
                    format: 'mp4',
                    codec: 'h265',
                    resolution: '1920x1080',
                    frameRate: 24,
                    bitrate: 8000,
                    audioCodec: 'aac',
                    audioBitrate: 192,
                },
                outputPath: '/exports/marketing-video-v2.mp4',
            },
            progress: 23,
            retryCount: 0,
            maxRetries: 3,
            startedAt: new Date(Date.now() - 300000), // 5 minutes ago
        },
        // Proxy generation jobs
        {
            projectId: projectIds[4],
            type: index_js_1.JobType.PROXY,
            status: index_js_1.JobStatus.COMPLETED,
            priority: 4,
            payload: {
                mediaFileId: mediaFileIds[5],
                proxySettings: {
                    resolution: '1280x720',
                    codec: 'h264',
                    bitrate: 2000,
                },
                outputPath: '/media/vacation/beach-scene-proxy.mp4',
            },
            progress: 100,
            result: {
                proxyPath: '/media/vacation/beach-scene-proxy.mp4',
                fileSize: 1024000,
            },
            retryCount: 0,
            maxRetries: 3,
            startedAt: new Date(Date.now() - 1800000), // 30 minutes ago
            completedAt: new Date(Date.now() - 1200000), // 20 minutes ago
        },
        // Extract jobs
        {
            projectId: projectIds[2],
            type: index_js_1.JobType.EXTRACT,
            status: index_js_1.JobStatus.CANCELLED,
            priority: 3,
            payload: {
                mediaFileId: mediaFileIds[4],
                extractType: 'thumbnail',
                timeCode: '00:01:30',
            },
            progress: 0,
            retryCount: 0,
            maxRetries: 3,
        },
        // Compile jobs
        {
            projectId: projectIds[3],
            type: index_js_1.JobType.COMPILE,
            status: index_js_1.JobStatus.RETRYING,
            priority: 2,
            payload: {
                editId: editIds[3],
                compileType: 'preview',
                timeRange: {
                    start: 0,
                    end: 60,
                },
            },
            progress: 0,
            error: 'Network timeout during compilation',
            retryCount: 1,
            maxRetries: 3,
            startedAt: new Date(Date.now() - 120000), // 2 minutes ago
        },
    ];
    const createdJobs = [];
    for (const jobData of jobs) {
        const job = await prisma.job.create({
            data: jobData,
        });
        createdJobs.push(job);
        console.log(`  ✅ Created job: ${job.type} - ${job.status} (${job.id})`);
    }
    console.log(`🎉 Successfully seeded ${createdJobs.length} jobs`);
    return createdJobs;
}
//# sourceMappingURL=jobs.js.map