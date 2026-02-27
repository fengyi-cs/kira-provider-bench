import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  insertTestCase,
  listTestCasesByAssembly,
} from "./db/queries.ts";
import { db } from "./db/index.ts";

export interface TestCase {
  id: string;
  case_id: string;
  suite: string;
  assembly_id: string;
  vars: string;
  user_input: string;
  created_at: string;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  total: number;
}

export interface CaseFilters {
  suite?: string;
  assembly_id?: string;
}

/**
 * Import test cases from a JSONL file.
 * Each line must be valid JSON with fields: { case_id, suite, vars, userInput }
 * - `userInput` is mapped to DB column `user_input`
 * - `vars` is stored as a JSON string
 * - Duplicate `case_id` values (within the same assembly) are skipped
 */
export function importCasesFromJSONL(
  filePath: string,
  assemblyId?: string
): ImportResult {
  const content = readFileSync(filePath, "utf-8");
  const lines = content.split("\n").filter((line) => line.trim() !== "");

  const effectiveAssemblyId = assemblyId ?? "";

  // Collect existing case_ids for this assembly to detect duplicates
  const existingCaseIds = new Set<string>();
  if (effectiveAssemblyId) {
    const existing = listTestCasesByAssembly.all(
      effectiveAssemblyId
    ) as TestCase[];
    for (const row of existing) {
      existingCaseIds.add(row.case_id);
    }
  } else {
    // No assembly filter — collect all case_ids
    const allCases = db
      .prepare("SELECT case_id FROM test_cases")
      .all() as { case_id: string }[];
    for (const row of allCases) {
      existingCaseIds.add(row.case_id);
    }
  }

  let imported = 0;
  let skipped = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new Error(
        `Invalid JSON on line ${i + 1}: ${line.substring(0, 100)}`
      );
    }

    const caseId = String(parsed.case_id ?? "");
    if (!caseId) {
      throw new Error(`Missing 'case_id' on line ${i + 1}`);
    }

    // Skip duplicates
    if (existingCaseIds.has(caseId)) {
      skipped++;
      continue;
    }

    const suite = String(parsed.suite ?? "default");
    const userInput = String(parsed.userInput ?? "");
    const vars =
      parsed.vars !== undefined && parsed.vars !== null
        ? typeof parsed.vars === "string"
          ? parsed.vars
          : JSON.stringify(parsed.vars)
        : "{}";

    const id = randomUUID();
    insertTestCase.run(id, caseId, suite, effectiveAssemblyId, vars, userInput);
    existingCaseIds.add(caseId);
    imported++;
  }

  return { imported, skipped, total: lines.length };
}

/**
 * List test cases with optional filters.
 */
export function listCases(filters?: CaseFilters): TestCase[] {
  if (filters?.assembly_id && filters?.suite) {
    return db
      .prepare(
        "SELECT * FROM test_cases WHERE assembly_id = ? AND suite = ? ORDER BY created_at DESC"
      )
      .all(filters.assembly_id, filters.suite) as TestCase[];
  }
  if (filters?.assembly_id) {
    return listTestCasesByAssembly.all(filters.assembly_id) as TestCase[];
  }
  if (filters?.suite) {
    return db
      .prepare(
        "SELECT * FROM test_cases WHERE suite = ? ORDER BY created_at DESC"
      )
      .all(filters.suite) as TestCase[];
  }
  return db
    .prepare("SELECT * FROM test_cases ORDER BY created_at DESC")
    .all() as TestCase[];
}

/**
 * Get total count of test cases.
 */
export function getCaseCount(): number {
  const result = db
    .prepare("SELECT COUNT(*) as count FROM test_cases")
    .get() as { count: number };
  return result.count;
}
