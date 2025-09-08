"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedEdits = seedEdits;
async function seedEdits(prisma, projectIds) {
    console.log('🌱 Seeding edits...');
    const edits = [
        {
            projectId: projectIds[0],
            name: 'Demo Video - Final Cut',
            description: 'Final edited version of the demo video',
            timeline: {
                version: '1.0',
                schema: 'otio_schema',
                tracks: [
                    {
                        name: 'Video Track 1',
                        kind: 'video',
                        clips: [
                            {
                                name: 'Intro Sequence',
                                source_range: { start_time: 0, duration: 30 },
                                media_reference: {
                                    name: 'intro-video.mp4',
                                    available_range: { start_time: 0, duration: 120.5 }
                                },
                                effects: [
                                    { name: 'Color Correction', enabled: true },
                                    { name: 'Fade In', duration: 1.0 }
                                ]
                            },
                            {
                                name: 'Main Content',
                                source_range: { start_time: 30, duration: 60 },
                                media_reference: {
                                    name: 'intro-video.mp4',
                                    available_range: { start_time: 30, duration: 90.5 }
                                }
                            }
                        ]
                    },
                    {
                        name: 'Audio Track 1',
                        kind: 'audio',
                        clips: [
                            {
                                name: 'Background Music',
                                source_range: { start_time: 0, duration: 90 },
                                media_reference: {
                                    name: 'background-music.wav',
                                    available_range: { start_time: 0, duration: 240.0 }
                                },
                                effects: [
                                    { name: 'Volume', level: -12 },
                                    { name: 'Fade In', duration: 2.0 },
                                    { name: 'Fade Out', duration: 3.0 }
                                ]
                            }
                        ]
                    }
                ],
                markers: [
                    { name: 'Intro Start', time: 0 },
                    { name: 'Main Content', time: 30 },
                    { name: 'End', time: 90 }
                ]
            },
            version: 3,
            locked: false,
        },
        {
            projectId: projectIds[1],
            name: 'Marketing Video v2',
            description: 'Second revision of marketing campaign video',
            timeline: {
                version: '1.0',
                schema: 'otio_schema',
                tracks: [
                    {
                        name: 'Main Video',
                        kind: 'video',
                        clips: [
                            {
                                name: 'Product Showcase',
                                source_range: { start_time: 0, duration: 150 },
                                media_reference: {
                                    name: 'product-showcase.mp4',
                                    available_range: { start_time: 15, duration: 165 }
                                },
                                effects: [
                                    { name: 'Color Grading', enabled: true },
                                    { name: 'Stabilization', enabled: true }
                                ]
                            }
                        ]
                    },
                    {
                        name: 'Graphics Overlay',
                        kind: 'video',
                        clips: [
                            {
                                name: 'Title Card',
                                source_range: { start_time: 0, duration: 5 },
                                effects: [
                                    { name: 'Fade In', duration: 0.5 },
                                    { name: 'Fade Out', duration: 0.5 }
                                ]
                            },
                            {
                                name: 'Lower Third',
                                source_range: { start_time: 30, duration: 10 }
                            }
                        ]
                    },
                    {
                        name: 'Voiceover',
                        kind: 'audio',
                        clips: [
                            {
                                name: 'VO Track',
                                source_range: { start_time: 0, duration: 150 },
                                media_reference: {
                                    name: 'voiceover.mp3',
                                    available_range: { start_time: 0, duration: 165 }
                                },
                                effects: [
                                    { name: 'EQ', enabled: true },
                                    { name: 'Noise Reduction', enabled: true }
                                ]
                            }
                        ]
                    }
                ]
            },
            version: 2,
            locked: true,
        },
        {
            projectId: projectIds[2],
            name: 'Tutorial Episode 1',
            description: 'First episode of product tutorial series',
            timeline: {
                version: '1.0',
                schema: 'otio_schema',
                tracks: [
                    {
                        name: 'Screen Recording',
                        kind: 'video',
                        clips: [
                            {
                                name: 'Interface Demo',
                                source_range: { start_time: 0, duration: 300 },
                                effects: [
                                    { name: 'Crop', enabled: true },
                                    { name: 'Scale', factor: 1.2 }
                                ]
                            }
                        ]
                    }
                ],
                chapters: [
                    { name: 'Introduction', time: 0 },
                    { name: 'Getting Started', time: 60 },
                    { name: 'Basic Features', time: 120 },
                    { name: 'Advanced Tips', time: 240 }
                ]
            },
            version: 1,
            locked: false,
        },
        {
            projectId: projectIds[3],
            name: 'Client Draft v1',
            description: 'First draft for client review',
            timeline: {
                version: '1.0',
                schema: 'otio_schema',
                tracks: [
                    {
                        name: 'Main Timeline',
                        kind: 'video',
                        clips: [
                            {
                                name: 'Opening Sequence',
                                source_range: { start_time: 0, duration: 45 }
                            },
                            {
                                name: 'Content Block 1',
                                source_range: { start_time: 45, duration: 90 }
                            },
                            {
                                name: 'Content Block 2',
                                source_range: { start_time: 135, duration: 90 }
                            }
                        ]
                    }
                ]
            },
            version: 1,
            locked: false,
        },
        {
            projectId: projectIds[4],
            name: 'Vacation Highlights',
            description: 'Best moments from family vacation',
            timeline: {
                version: '1.0',
                schema: 'otio_schema',
                tracks: [
                    {
                        name: 'Main Video',
                        kind: 'video',
                        clips: [
                            {
                                name: 'Beach Scene',
                                source_range: { start_time: 50, duration: 120 },
                                media_reference: {
                                    name: 'beach-scene.mov',
                                    available_range: { start_time: 0, duration: 300 }
                                },
                                effects: [
                                    { name: 'Color Enhancement', enabled: true },
                                    { name: 'Stabilization', enabled: true }
                                ]
                            }
                        ]
                    },
                    {
                        name: 'Music',
                        kind: 'audio',
                        clips: [
                            {
                                name: 'Vacation Soundtrack',
                                source_range: { start_time: 0, duration: 120 },
                                effects: [
                                    { name: 'Volume', level: -8 }
                                ]
                            }
                        ]
                    }
                ]
            },
            version: 1,
            locked: false,
        },
    ];
    const createdEdits = [];
    for (const editData of edits) {
        const edit = await prisma.edit.create({
            data: editData,
        });
        createdEdits.push(edit);
        console.log(`  ✅ Created edit: ${edit.name} (${edit.id})`);
    }
    console.log(`🎉 Successfully seeded ${createdEdits.length} edits`);
    return createdEdits;
}
//# sourceMappingURL=edits.js.map