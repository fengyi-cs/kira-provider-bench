import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, relative } from "node:path";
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

export interface ImportAssembliesResult {
  imported: number;
  skipped: number;
  total: number;
  assemblies: Assembly[];
  errors: string[];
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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeTemplateVersion(rawVersion: string): string {
  const version = rawVersion.trim();
  if (!version) return "M-1.0.0";
  if (version.startsWith("M-")) return version;
  if (/^\d+(\.\d+)*$/.test(version)) return `M-${version}`;
  return version;
}

function inferTemplateNameVersion(
  filePath: string,
  parsed: Record<string, unknown>
): { name: string; version: string } {
  const base = basename(filePath, extname(filePath));
  const parent = basename(dirname(filePath));
  const fileNameParts = base.includes("@")
    ? [base.slice(0, base.indexOf("@")), base.slice(base.indexOf("@") + 1)]
    : [base, ""];
  const parentParts = parent.includes("@")
    ? [parent.slice(0, parent.indexOf("@")), parent.slice(parent.indexOf("@") + 1)]
    : [parent, ""];

  const parsedModel = typeof parsed.model === "string"
    ? parsed.model.trim()
    : typeof parsed.model_name === "string"
      ? parsed.model_name.trim()
      : "";

  const parsedVersionValue = parsed.model_version ?? parsed.version;
  const parsedVersion =
    typeof parsedVersionValue === "string" || typeof parsedVersionValue === "number"
      ? String(parsedVersionValue).trim()
      : "";

  const fallbackName = fileNameParts[0]?.trim() || parentParts[0]?.trim() || "unknown-model";
  const fallbackVersion = fileNameParts[1]?.trim() || parentParts[1]?.trim() || "1.0.0";

  const name = parsedModel || fallbackName;
  const version = normalizeTemplateVersion(parsedVersion || fallbackVersion);

  return { name, version };
}

function collectJsonFilesRecursively(targetPath: string): string[] {
  const stat = statSync(targetPath);
  if (stat.isFile()) {
    return extname(targetPath).toLowerCase() === ".json" ? [targetPath] : [];
  }
  if (!stat.isDirectory()) {
    return [];
  }

  const result: string[] = [];
  const entries = readdirSync(targetPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = `${targetPath}/${entry.name}`;
    if (entry.isDirectory()) {
      result.push(...collectJsonFilesRecursively(fullPath));
      continue;
    }
    if (entry.isFile() && extname(entry.name).toLowerCase() === ".json") {
      result.push(fullPath);
    }
  }
  return result;
}

export function importAssembliesFromPath(targetPath: string): ImportAssembliesResult {
  const jsonFiles = collectJsonFilesRecursively(targetPath);
  if (jsonFiles.length === 0) {
    throw new Error(`No JSON template files found under '${targetPath}'`);
  }

  const existing = listAssembliesStmt.all() as Assembly[];
  const fingerprints = new Set(
    existing.map((item) => `${item.name}@@${item.version}@@${item.platform_json}`)
  );

  const importedAssemblies: Assembly[] = [];
  const errors: string[] = [];
  let skipped = 0;

  for (const filePath of jsonFiles) {
    let rawJson = "";
    try {
      rawJson = readFileSync(filePath, "utf-8");
    } catch {
      skipped++;
      errors.push(`Cannot read '${relative(targetPath, filePath)}'`);
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      skipped++;
      errors.push(`Invalid JSON in '${relative(targetPath, filePath)}'`);
      continue;
    }

    if (!isPlainObject(parsed)) {
      skipped++;
      errors.push(`Template root must be object in '${relative(targetPath, filePath)}'`);
      continue;
    }

    try {
      validatePlatformJson(parsed, filePath);
    } catch (err) {
      skipped++;
      errors.push(err instanceof Error ? err.message : `Invalid template '${filePath}'`);
      continue;
    }

    const { name, version } = inferTemplateNameVersion(filePath, parsed);
    const platformJsonStr = JSON.stringify(parsed);
    const fingerprint = `${name}@@${version}@@${platformJsonStr}`;
    if (fingerprints.has(fingerprint)) {
      skipped++;
      continue;
    }

    try {
      const id = randomUUID();
      insertAssembly.run(id, name, version, platformJsonStr);
      const created = getAssembly(id);
      if (!created) {
        skipped++;
        errors.push(`Failed to insert template from '${relative(targetPath, filePath)}'`);
        continue;
      }
      fingerprints.add(fingerprint);
      importedAssemblies.push(created);
    } catch (err) {
      skipped++;
      errors.push(err instanceof Error ? err.message : `Insert failed for '${filePath}'`);
    }
  }

  return {
    imported: importedAssemblies.length,
    skipped,
    total: jsonFiles.length,
    assemblies: importedAssemblies,
    errors,
  };
}

export function importAssembly(dirPath: string): Assembly {
  const result = importAssembliesFromPath(dirPath);
  const first = result.assemblies[0];
  if (first) {
    return first;
  }
  const message = result.errors[0]
    ?? `No valid model template JSON found under '${dirPath}'`;
  throw new Error(message);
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
