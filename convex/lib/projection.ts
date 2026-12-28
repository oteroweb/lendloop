import type { PublicToolSummary, ToolCategory } from "./types";

export interface RawToolRecord {
  _id: string;
  name: string;
  category: ToolCategory;
  condition?: string;
  description?: string;
  isAvailable?: boolean;
  ownerId?: string;
  ownerEmail?: string;
  ownerName?: string;
  [key: string]: unknown;
}

/**
 * Strictly projects a tool record for the unauthenticated public board.
 * Data minimization: ONLY id, name, and category are exposed.
 * Owner IDs, owner emails, owner names, descriptions, and internal metadata
 * are never returned on the public route.
 */
export function toPublicToolSummary(tool: RawToolRecord): PublicToolSummary {
  return {
    id: String(tool._id),
    name: tool.name,
    category: tool.category
  };
}

export function projectPublicAvailableTools(
  tools: RawToolRecord[]
): PublicToolSummary[] {
  return tools
    .filter((tool) => tool.isAvailable === true)
    .map(toPublicToolSummary);
}
