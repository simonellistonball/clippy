import { PrismaClient } from '../../src/generated/prisma-client/index.js';
export declare function seedProjects(prisma: PrismaClient): Promise<{
    name: string;
    id: string;
    description: string | null;
    settings: import("@/generated/prisma-client/runtime/library.js").JsonValue | null;
    createdAt: Date;
    updatedAt: Date;
}[]>;
//# sourceMappingURL=projects.d.ts.map