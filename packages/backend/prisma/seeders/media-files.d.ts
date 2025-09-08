import { PrismaClient } from '../../src/generated/prisma-client/index.js';
export declare function seedMediaFiles(prisma: PrismaClient, projectIds: string[]): Promise<{
    id: string;
    createdAt: Date;
    updatedAt: Date;
    projectId: string | null;
    path: string;
    hash: string;
    type: import("../../src/generated/prisma-client/index.js").$Enums.MediaType;
    metadata: import("@/generated/prisma-client/runtime/library.js").JsonValue;
    analysis: import("@/generated/prisma-client/runtime/library.js").JsonValue | null;
    proxyPath: string | null;
}[]>;
//# sourceMappingURL=media-files.d.ts.map