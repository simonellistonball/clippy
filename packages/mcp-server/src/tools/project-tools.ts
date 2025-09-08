import { z } from "zod";
import { Tool } from "./types.js";

/**
 * Project management tools
 */

// project.create
export const projectCreate: Tool = {
  name: "project.create",
  description: "Create a new project for organizing edits and clips",
  inputSchema: z.object({
    name: z.string().min(1, "Project name is required"),
    description: z.string().optional(),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.createProject(args);
    return {
      projectId: result.id,
      name: result.name,
      createdAt: result.createdAt,
    };
  },
};

// project.list
export const projectList: Tool = {
  name: "project.list",
  description: "List all available projects",
  inputSchema: z.object({}),
  execute: async (args, apiClient) => {
    const result = await apiClient.listProjects();
    return {
      projects: result.items.map((project: any) => ({
        id: project.id,
        name: project.name,
        description: project.description,
        editCount: project._count?.edits || 0,
        clipCount: project._count?.clips || 0,
        lastAccessed: project.updatedAt,
      })),
    };
  },
};

// project.open
export const projectOpen: Tool = {
  name: "project.open",
  description: "Open a project for the current session",
  inputSchema: z.object({
    projectId: z.string().min(1, "Project ID is required"),
  }),
  execute: async (args, apiClient) => {
    const result = await apiClient.openProject(args.projectId);
    return result;
  },
};

export const projectTools = [projectCreate, projectList, projectOpen];