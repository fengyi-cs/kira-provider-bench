import type { Assembly } from "../assemblies.ts";
import type { TestCase } from "../cases.ts";

export interface BuiltMessage {
  role: string;
  content: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseVars(rawVars: string, caseId: string): Record<string, unknown> {
  if (!rawVars.trim()) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawVars);
  } catch {
    throw new Error(`Invalid JSON in case.vars for case_id='${caseId}'`);
  }

  if (!isPlainObject(parsed)) {
    throw new Error(`case.vars must be a JSON object for case_id='${caseId}'`);
  }

  return parsed;
}

function resolveSlotValue(vars: Record<string, unknown>, key: string): string {
  if (key in vars) {
    const value = vars[key];
    return typeof value === "string" ? value : "";
  }

  const parts = key.split(".");
  let current: unknown = vars;
  for (const part of parts) {
    if (!isPlainObject(current)) {
      return "";
    }
    current = current[part];
  }

  return typeof current === "string" ? current : "";
}

function renderSlots(template: string, vars: Record<string, unknown>): string {
  return template.replace(/{{\s*([^{}]+?)\s*}}/g, (_match, rawPath: string) => {
    const path = rawPath.trim();
    if (!path) return "";
    return resolveSlotValue(vars, path);
  });
}

function coerceContent(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    const texts: string[] = [];
    for (const part of value) {
      if (isPlainObject(part) && typeof part.text === "string") {
        texts.push(part.text);
      }
    }
    return texts.join("");
  }

  return "";
}

function coerceMessage(item: unknown, defaultRole: string): BuiltMessage | null {
  if (typeof item === "string") {
    return { role: defaultRole, content: item };
  }

  if (!isPlainObject(item)) {
    return null;
  }

  const role = typeof item.role === "string" ? item.role : defaultRole;
  const content = coerceContent(item.content);
  if (!content) {
    return null;
  }

  return { role, content };
}

function normalizeTemplateSection(section: unknown, defaultRole: string): BuiltMessage[] {
  if (typeof section === "string") {
    return [{ role: defaultRole, content: section }];
  }

  if (Array.isArray(section)) {
    const result: BuiltMessage[] = [];
    for (const item of section) {
      const message = coerceMessage(item, defaultRole);
      if (message) {
        result.push(message);
      }
    }
    return result;
  }

  if (isPlainObject(section) && Array.isArray(section.messages)) {
    return normalizeTemplateSection(section.messages, defaultRole);
  }

  const single = coerceMessage(section, defaultRole);
  return single ? [single] : [];
}

function parsePlatformJSON(platformJSON: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(platformJSON);
  } catch {
    throw new Error("assembly.platform_json is not valid JSON");
  }

  if (!isPlainObject(parsed)) {
    throw new Error("assembly.platform_json must be a JSON object");
  }

  return parsed;
}

export function buildMessages(assembly: Assembly, testCase: TestCase): BuiltMessage[] {
  const platform = parsePlatformJSON(assembly.platform_json);
  const vars = parseVars(testCase.vars, testCase.case_id);
  const camelUserInput = (testCase as unknown as { userInput?: unknown }).userInput;
  const userInput =
    typeof camelUserInput === "string" && camelUserInput.length > 0
      ? camelUserInput
      : testCase.user_input;

  const renderVars: Record<string, unknown> = {
    ...vars,
    user_input: userInput,
    userInput,
  };

  const header = normalizeTemplateSection(platform.header_template, "system");
  const user = normalizeTemplateSection(platform.user_content_template, "user");
  const footer = normalizeTemplateSection(platform.footer_template, "system");

  const ordered = [...header, ...user, ...footer];
  return ordered.map((message) => ({
    role: message.role,
    content: renderSlots(message.content, renderVars),
  }));
}
