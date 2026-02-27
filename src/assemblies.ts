import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import {
  deleteAssembly as deleteAssemblyStmt,
  deleteTestCasesByAssembly,
  insertAssembly,
  getAssembly as getAssemblyStmt,
  listAssemblies as listAssembliesStmt,
} from "./db/queries.ts";

export interface Assembly {
  id: string;
  name: string;
  version: string;
  platform_json: string;
  created_at: string;
}

export interface UploadTemplateInput {
  name: string;
  version: string;
  platform_json: string;
}

const REQUIRED_KEYS = [
  "header_template",
  "footer_template",
  "user_content_template",
] as const;

/**
 * Import an assembly from a directory containing platform.json.
 * Directory basename must follow the `name@version` convention.
 * Required keys in platform.json: header_template, footer_template, user_content_template.
 */
function validatePlatformJson(parsed: Record<string, unknown>, sourceName: string): void {
  for (const key of REQUIRED_KEYS) {
    if (!(key in parsed)) {
      throw new Error(`Missing required key '${key}' in '${sourceName}'`);
    }
  }
}

export function importAssembly(dirPath: string): Assembly {
  // Parse name@version from directory basename
  const dirName = basename(dirPath);
  if (!dirName.includes("@")) {
    throw new Error(
      `Invalid assembly directory name '${dirName}': expected format 'name@version' (must contain '@')`
    );
  }

  const atIndex = dirName.indexOf("@");
  const name = dirName.substring(0, atIndex);
  const version = dirName.substring(atIndex + 1);

  if (!name) {
    throw new Error(
      `Invalid assembly directory name '${dirName}': name part before '@' is empty`
    );
  }
  if (!version) {
    throw new Error(
      `Invalid assembly directory name '${dirName}': version part after '@' is empty`
    );
  }

  // Read and parse platform.json
  const platformPath = `${dirPath}/platform.json`;
  let rawJson: string;
  try {
    rawJson = readFileSync(platformPath, "utf-8");
  } catch {
    throw new Error(
      `Cannot read platform.json at '${platformPath}': file not found or not readable`
    );
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error(
      `Invalid JSON in '${platformPath}': file is not valid JSON`
    );
  }

  validatePlatformJson(parsed, platformPath);

  // Store in DB
  const id = randomUUID();
  const platformJsonStr = JSON.stringify(parsed);
  insertAssembly.run(id, name, version, platformJsonStr);

  const created = getAssembly(id);
  if (!created) {
    throw new Error("Failed to insert assembly into database");
  }
  return created;
}

export function createTemplateFromJson(input: UploadTemplateInput): Assembly {
  const name = input.name?.trim();
  const version = input.version?.trim();
  const rawJson = input.platform_json?.trim();

  if (!name) throw new Error("Template name is required");
  if (!version) throw new Error("Template version is required");
  if (!rawJson) throw new Error("platform_json is required");

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    throw new Error("Invalid JSON in template file");
  }

  validatePlatformJson(parsed, `${name}@${version}`);

  const id = randomUUID();
  insertAssembly.run(id, name, version, JSON.stringify(parsed));
  const created = getAssembly(id);
  if (!created) throw new Error("Failed to insert template into database");
  return created;
}

export function deleteTemplate(id: string): { success: boolean } {
  deleteTestCasesByAssembly.run(id);
  const result = deleteAssemblyStmt.run(id) as { changes?: number };
  return { success: (result.changes ?? 0) > 0 };
}

/**
 * List all assemblies, ordered by created_at DESC.
 */
export function listAssemblies(): Assembly[] {
  return listAssembliesStmt.all() as Assembly[];
}

/**
 * Get a single assembly by ID.
 */
export function getAssembly(id: string): Assembly | null {
  const result = getAssemblyStmt.get(id) as Assembly | undefined;
  return result ?? null;
}
