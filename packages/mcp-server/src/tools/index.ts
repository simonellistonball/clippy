/**
 * All MCP tools for Clippy video editor
 */

import { projectTools } from "./project-tools.js";
import { mediaTools } from "./media-tools.js";
import { editTools } from "./edit-tools.js";
import { clipTools } from "./clip-tools.js";
import { compilationTools } from "./compilation-tools.js";
import { renderTools } from "./render-tools.js";
import { analysisTools } from "./analysis-tools.js";
import { jobTools } from "./job-tools.js";

/**
 * Complete list of all available MCP tools
 */
export const tools = [
  ...projectTools,
  ...mediaTools,
  ...editTools,
  ...clipTools,
  ...compilationTools,
  ...renderTools,
  ...analysisTools,
  ...jobTools,
];

/**
 * Tool categories for organization
 */
export const toolCategories = {
  project: projectTools,
  media: mediaTools,
  edit: editTools,
  clips: clipTools,
  compilation: compilationTools,
  render: renderTools,
  analysis: analysisTools,
  jobs: jobTools,
};

/**
 * Get tools by category
 */
export function getToolsByCategory(category: keyof typeof toolCategories) {
  return toolCategories[category];
}

/**
 * Get tool by name
 */
export function getToolByName(name: string) {
  return tools.find((tool) => tool.name === name);
}

/**
 * Tool count by category
 */
export const toolCounts = {
  total: tools.length,
  project: projectTools.length,
  media: mediaTools.length,
  edit: editTools.length,
  clips: clipTools.length,
  compilation: compilationTools.length,
  render: renderTools.length,
  analysis: analysisTools.length,
  jobs: jobTools.length,
};

console.log(`Loaded ${toolCounts.total} MCP tools for Clippy:`);
console.log(`- Project: ${toolCounts.project}`);
console.log(`- Media: ${toolCounts.media}`);
console.log(`- Edit: ${toolCounts.edit}`);
console.log(`- Clips: ${toolCounts.clips}`);
console.log(`- Compilation: ${toolCounts.compilation}`);
console.log(`- Render: ${toolCounts.render}`);
console.log(`- Analysis: ${toolCounts.analysis}`);
console.log(`- Jobs: ${toolCounts.jobs}`);