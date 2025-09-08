"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedMediaFiles = seedMediaFiles;
const index_js_1 = require("../../src/generated/prisma-client/index.js");
const crypto_1 = require("crypto");
async function seedMediaFiles(prisma, projectIds) {
    console.log('🌱 Seeding media files...');
    // Helper function to generate a hash for a file path
    const generateFileHash = (path) => {
        return (0, crypto_1.createHash)('sha256').update(path + Date.now()).digest('hex');
    };
    const mediaFiles = [
        // Video files
        {
            projectId: projectIds[0],
            path: '/media/demo/intro-video.mp4',
            type: index_js_1.MediaType.VIDEO,
            metadata: {
                duration: 120.5,
                width: 1920,
                height: 1080,
                frameRate: 30,
                bitrate: 5000,
                codec: 'H.264',
                audioCodec: 'AAC',
                audioChannels: 2,
                audioSampleRate: 48000,
            },
            analysis: {
                scenes: [
                    { startTime: 0, endTime: 30, description: 'Opening sequence' },
                    { startTime: 30, endTime: 90, description: 'Main content' },
                    { startTime: 90, endTime: 120.5, description: 'Closing credits' },
                ],
                objects: ['person', 'laptop', 'office'],
                transcript: 'Welcome to our demo video. This showcases the capabilities of our video editing platform.',
            },
            proxyPath: '/media/demo/intro-video-proxy.mp4',
        },
        {
            projectId: projectIds[1],
            path: '/media/marketing/product-showcase.mp4',
            type: index_js_1.MediaType.VIDEO,
            metadata: {
                duration: 180.0,
                width: 1920,
                height: 1080,
                frameRate: 24,
                bitrate: 8000,
                codec: 'H.265',
                audioCodec: 'AAC',
                audioChannels: 2,
                audioSampleRate: 48000,
            },
            analysis: {
                scenes: [
                    { startTime: 0, endTime: 45, description: 'Product introduction' },
                    { startTime: 45, endTime: 135, description: 'Feature demonstration' },
                    { startTime: 135, endTime: 180, description: 'Call to action' },
                ],
                objects: ['product', 'hands', 'interface'],
            },
            proxyPath: '/media/marketing/product-showcase-proxy.mp4',
        },
        // Audio files
        {
            projectId: projectIds[0],
            path: '/media/demo/background-music.wav',
            type: index_js_1.MediaType.AUDIO,
            metadata: {
                duration: 240.0,
                codec: 'PCM',
                channels: 2,
                sampleRate: 48000,
                bitDepth: 24,
                bitrate: 2304,
            },
            analysis: {
                bpm: 120,
                key: 'C major',
                genre: 'ambient',
                mood: 'calm',
            },
        },
        {
            projectId: projectIds[1],
            path: '/media/marketing/voiceover.mp3',
            type: index_js_1.MediaType.AUDIO,
            metadata: {
                duration: 165.0,
                codec: 'MP3',
                channels: 1,
                sampleRate: 44100,
                bitrate: 128,
            },
            analysis: {
                transcript: 'Introducing our revolutionary new product that will change the way you work...',
                speaker: 'male',
                language: 'en-US',
                confidence: 0.95,
            },
        },
        // Image files
        {
            projectId: projectIds[2],
            path: '/media/tutorial/thumbnail.png',
            type: index_js_1.MediaType.IMAGE,
            metadata: {
                width: 1920,
                height: 1080,
                format: 'PNG',
                colorSpace: 'sRGB',
                hasTransparency: false,
                fileSize: 2048576,
            },
            analysis: {
                colors: ['#FF6B35', '#004E89', '#FFFFFF'],
                objects: ['text', 'logo', 'gradient'],
                faces: 0,
            },
        },
        {
            projectId: projectIds[3],
            path: '/media/client/logo-overlay.svg',
            type: index_js_1.MediaType.IMAGE,
            metadata: {
                width: 512,
                height: 512,
                format: 'SVG',
                colorSpace: 'sRGB',
                hasTransparency: true,
                fileSize: 8192,
            },
            analysis: {
                vectorElements: ['path', 'text'],
                colors: ['#1B365D', '#FFFFFF'],
                scalable: true,
            },
        },
        // Additional files for variety
        {
            projectId: projectIds[4],
            path: '/media/vacation/beach-scene.mov',
            type: index_js_1.MediaType.VIDEO,
            metadata: {
                duration: 300.0,
                width: 3840,
                height: 2160,
                frameRate: 60,
                bitrate: 25000,
                codec: 'ProRes',
                audioCodec: 'PCM',
                audioChannels: 2,
                audioSampleRate: 48000,
            },
            analysis: {
                scenes: [
                    { startTime: 0, endTime: 100, description: 'Beach panorama' },
                    { startTime: 100, endTime: 200, description: 'Family activities' },
                    { startTime: 200, endTime: 300, description: 'Sunset' },
                ],
                objects: ['beach', 'people', 'ocean', 'sunset'],
                motion: 'stabilized',
            },
            proxyPath: '/media/vacation/beach-scene-proxy.mp4',
        },
        {
            projectId: projectIds[0],
            path: '/media/demo/sound-effects.aiff',
            type: index_js_1.MediaType.AUDIO,
            metadata: {
                duration: 30.0,
                codec: 'AIFF',
                channels: 2,
                sampleRate: 96000,
                bitDepth: 24,
                bitrate: 4608,
            },
            analysis: {
                type: 'sound-effects',
                effects: ['whoosh', 'click', 'beep'],
            },
        },
    ];
    const createdMediaFiles = [];
    for (const mediaData of mediaFiles) {
        const mediaFile = await prisma.mediaFile.create({
            data: {
                ...mediaData,
                hash: generateFileHash(mediaData.path),
            },
        });
        createdMediaFiles.push(mediaFile);
        console.log(`  ✅ Created media file: ${mediaData.path} (${mediaFile.id})`);
    }
    console.log(`🎉 Successfully seeded ${createdMediaFiles.length} media files`);
    return createdMediaFiles;
}
//# sourceMappingURL=media-files.js.map