"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedProjects = seedProjects;
async function seedProjects(prisma) {
    console.log('🌱 Seeding projects...');
    const projects = [
        {
            name: 'Demo Project',
            description: 'A demonstration project showcasing video editing capabilities',
            settings: {
                videoFormat: '1920x1080',
                frameRate: 30,
                audioFormat: 'PCM 48kHz',
            },
        },
        {
            name: 'Marketing Campaign 2024',
            description: 'Marketing video assets for the 2024 campaign',
            settings: {
                videoFormat: '1920x1080',
                frameRate: 24,
                audioFormat: 'AAC 48kHz',
                watermark: true,
            },
        },
        {
            name: 'Product Tutorial Series',
            description: 'Educational content for product onboarding',
            settings: {
                videoFormat: '1280x720',
                frameRate: 30,
                audioFormat: 'PCM 44.1kHz',
                chapters: true,
            },
        },
        {
            name: 'Client Work - ABC Corp',
            description: 'Video editing project for ABC Corporation',
            settings: {
                videoFormat: '3840x2160',
                frameRate: 25,
                audioFormat: 'PCM 96kHz',
                colorProfile: 'Rec.2020',
            },
        },
        {
            name: 'Personal Vacation Clips',
            description: 'Family vacation video compilation',
            settings: {
                videoFormat: '1920x1080',
                frameRate: 60,
                audioFormat: 'AAC 48kHz',
                stabilization: true,
            },
        },
    ];
    const createdProjects = [];
    for (const projectData of projects) {
        const project = await prisma.project.create({
            data: projectData,
        });
        createdProjects.push(project);
        console.log(`  ✅ Created project: ${project.name} (${project.id})`);
    }
    console.log(`🎉 Successfully seeded ${createdProjects.length} projects`);
    return createdProjects;
}
//# sourceMappingURL=projects.js.map