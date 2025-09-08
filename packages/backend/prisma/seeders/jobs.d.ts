import { PrismaClient } from '../../src/generated/prisma-client/index.js';
export declare function seedJobs(prisma: PrismaClient, projectIds: string[], mediaFileIds: string[], editIds: string[]): Promise<{
    error: string | null;
    result: import("@/generated/prisma-client/runtime/library.js").JsonValue | null;
    id: string;
    createdAt: Date;
    projectId: string | null;
    type: import("../../src/generated/prisma-client/index.js").$Enums.JobType;
    status: import("../../src/generated/prisma-client/index.js").$Enums.JobStatus;
    priority: number;
    payload: import("@/generated/prisma-client/runtime/library.js").JsonValue;
    progress: number;
    retryCount: number;
    maxRetries: number;
    dependsOn: string | null;
    startedAt: Date | null;
    completedAt: Date | null;
}[]>;
//# sourceMappingURL=jobs.d.ts.map