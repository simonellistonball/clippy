import { PrismaClient } from '../../src/generated/prisma-client/index.js';
export declare function seedEdits(prisma: PrismaClient, projectIds: string[]): Promise<{
    name: string;
    id: string;
    description: string | null;
    createdAt: Date;
    updatedAt: Date;
    projectId: string;
    timeline: import("@/generated/prisma-client/runtime/library.js").JsonValue;
    version: number;
    locked: boolean;
    fps: number | null;
    resolution: import("@/generated/prisma-client/runtime/library.js").JsonValue | null;
}[]>;
//# sourceMappingURL=edits.d.ts.map