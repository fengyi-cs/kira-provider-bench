/**
 * AI 增强模块
 *
 * 提供三个核心功能：
 * 1. fillSlots — 从 user_content_template 提取 {{slot}} 并为缺失 slot 生成填充值
 * 2. rewriteUserInput — 用 AI 改写用户输入（润色/扩展）
 * 3. enhanceReport — 为指标数据生成中文分析叙述
 *
 * 所有函数在无 AI 配置时优雅降级（返回 null/原值/部分结果）。
 */

import type { AIConfig } from "./config.ts";
import type { AggregatedMetrics } from "../engine/metrics.ts";

// ---------------------------------------------------------------------------
// Slot extraction — 与 message-builder.ts 的 {{slot.path}} 语法一致
// ---------------------------------------------------------------------------

const SLOT_PATTERN = /\{\{\s*([^{}]+?)\s*\}\}/g;

/**
 * 从模板文本中提取所有 slot 路径。
 * 与 message-builder.ts 的 renderSlots 使用相同的正则。
 */
export function extractSlotPaths(template: string): string[] {
  const paths: string[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;

  // Reset lastIndex for safety
  SLOT_PATTERN.lastIndex = 0;
  while ((match = SLOT_PATTERN.exec(template)) !== null) {
    const path = match[1]!.trim();
    if (path && !seen.has(path)) {
      seen.add(path);
      paths.push(path);
    }
  }

  return paths;
}

/**
 * 识别模板中缺失的 slot（在 vars 中无对应值的 slot）。
 */
export function findMissingSlots(
  template: string,
  vars: Record<string, unknown>,
): string[] {
  const allPaths = extractSlotPaths(template);
  const missing: string[] = [];

  for (const path of allPaths) {
    if (!hasSlotValue(vars, path)) {
      missing.push(path);
    }
  }

  return missing;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 检查 vars 中是否存在给定 slot 路径的非空值。
 * 支持点路径（如 "character.name"）。
 */
function hasSlotValue(vars: Record<string, unknown>, path: string): boolean {
  // Direct key lookup first
  if (path in vars) {
    const value = vars[path];
    return typeof value === "string" ? value.trim() !== "" : value !== undefined && value !== null;
  }

  // Dot-path traversal
  const parts = path.split(".");
  let current: unknown = vars;
  for (const part of parts) {
    if (!isPlainObject(current)) {
      return false;
    }
    current = current[part];
  }

  if (current === undefined || current === null) {
    return false;
  }
  return typeof current === "string" ? current.trim() !== "" : true;
}

// ---------------------------------------------------------------------------
// AI request helper (non-streaming, simple request)
// ---------------------------------------------------------------------------

interface AIRequestOptions {
  config: AIConfig;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
}

async function aiRequest(options: AIRequestOptions): Promise<string | null> {
  const { config, systemPrompt, userPrompt, temperature = 0.7, maxTokens = 2048 } = options;

  const url = `${config.base_url.replace(/\/+$/, "")}/v1/chat/completions`;
  const body = JSON.stringify({
    model: config.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature,
    max_tokens: maxTokens,
    stream: false,
  });

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.api_key}`,
      },
      body,
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as Record<string, unknown>;
    const choices = data.choices;
    if (!Array.isArray(choices) || choices.length === 0) {
      return null;
    }

    const first = choices[0] as Record<string, unknown>;
    const message = first.message;
    if (!isPlainObject(message) || typeof message.content !== "string") {
      return null;
    }

    return message.content;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface FillSlotsResult {
  /** 填充后的完整 vars（已有值不覆盖） */
  vars: Record<string, unknown>;
  /** 本次 AI 填充的 slot 路径列表 */
  filled: string[];
  /** 仍然缺失的 slot 路径（AI 未能填充） */
  stillMissing: string[];
}

/**
 * 为缺失的 slot 生成填充值。
 *
 * - 已有值的 slot 不会被覆盖
 * - 无 AI 配置时返回 null（调用方使用原始 vars）
 * - AI 调用失败时返回部分结果（已填充的 + 仍缺失的）
 */
export async function fillSlots(
  caseVars: Record<string, unknown>,
  assembly: { platform_json: string },
  aiConfig: AIConfig | null,
): Promise<FillSlotsResult | null> {
  // Extract user_content_template from platform_json
  let platformData: Record<string, unknown>;
  try {
    platformData = JSON.parse(assembly.platform_json) as Record<string, unknown>;
  } catch {
    return null;
  }

  const userTemplate = extractTemplateText(platformData.user_content_template);
  if (!userTemplate) {
    return null;
  }

  const missing = findMissingSlots(userTemplate, caseVars);
  if (missing.length === 0) {
    return { vars: { ...caseVars }, filled: [], stillMissing: [] };
  }

  // No AI config — return identification only
  if (!aiConfig) {
    return null;
  }

  const systemPrompt =
    "你是一个创意写作助手。根据给定的模板 slot 名称，生成合理的中文填充值。" +
    "以 JSON 对象格式返回，键为 slot 路径，值为填充文本。仅返回 JSON，不要其他内容。";

  const userPrompt =
    `以下模板 slot 需要填充值：\n${missing.map((s) => `- ${s}`).join("\n")}\n\n` +
    `已有变量上下文：\n${JSON.stringify(caseVars, null, 2)}`;

  const aiResponse = await aiRequest({
    config: aiConfig,
    systemPrompt,
    userPrompt,
    temperature: 0.7,
    maxTokens: 1024,
  });

  if (!aiResponse) {
    return { vars: { ...caseVars }, filled: [], stillMissing: missing };
  }

  // Parse AI response as JSON
  let generated: Record<string, unknown>;
  try {
    // Try to extract JSON from potential markdown code block
    const jsonMatch = aiResponse.match(/```(?:json)?\s*([\s\S]*?)```/);
    const jsonText = jsonMatch ? jsonMatch[1]!.trim() : aiResponse.trim();
    generated = JSON.parse(jsonText) as Record<string, unknown>;
  } catch {
    return { vars: { ...caseVars }, filled: [], stillMissing: missing };
  }

  if (!isPlainObject(generated)) {
    return { vars: { ...caseVars }, filled: [], stillMissing: missing };
  }

  // Merge: only fill missing slots, never overwrite existing
  const merged = { ...caseVars };
  const filled: string[] = [];
  const stillMissing: string[] = [];

  for (const slot of missing) {
    if (slot in generated && typeof generated[slot] === "string") {
      setNestedValue(merged, slot, generated[slot] as string);
      filled.push(slot);
    } else {
      stillMissing.push(slot);
    }
  }

  return { vars: merged, filled, stillMissing };
}

/**
 * 用 AI 改写用户输入。
 *
 * 无 AI 配置时返回原始输入。
 * AI 调用失败时返回原始输入。
 */
export async function rewriteUserInput(
  originalInput: string,
  aiConfig: AIConfig | null,
): Promise<string> {
  if (!aiConfig) {
    return originalInput;
  }

  if (!originalInput.trim()) {
    return originalInput;
  }

  const systemPrompt =
    "你是一个文本润色助手。改写以下用户输入，使其更自然、更具表现力，但保持原意不变。" +
    "仅返回改写后的文本，不要添加解释或标记。";

  const result = await aiRequest({
    config: aiConfig,
    systemPrompt,
    userPrompt: originalInput,
    temperature: 0.8,
    maxTokens: 1024,
  });

  return result ?? originalInput;
}

export interface ChannelReportMetrics {
  channel_name: string;
  metrics: AggregatedMetrics;
}

export interface EnhancedReport {
  /** AI 生成的中文分析叙述 */
  narrative: string | null;
  /** 原始指标数据（透传） */
  overall: AggregatedMetrics;
  /** 各通道指标（透传） */
  channels: ChannelReportMetrics[];
}

/**
 * 为测试指标生成中文分析叙述。
 *
 * 无 AI 配置时返回 narrative=null 的结构（指标数据仍然透传）。
 * AI 调用失败时同样返回 narrative=null。
 */
export async function enhanceReport(
  overall: AggregatedMetrics,
  channelResults: ChannelReportMetrics[],
  aiConfig: AIConfig | null,
): Promise<EnhancedReport> {
  const base: EnhancedReport = {
    narrative: null,
    overall,
    channels: channelResults,
  };

  if (!aiConfig) {
    return base;
  }

  const systemPrompt =
    "你是一个技术报告分析师。根据提供的 benchmark 测试指标数据，生成简洁的中文分析叙述。" +
    "重点关注：连通率、拒答率、截断率、响应时间的表现与差异。" +
    "如有多个通道，对比分析各通道表现。语言简洁专业，适合技术报告。";

  const dataPayload = {
    overall,
    channels: channelResults.map((c) => ({
      name: c.channel_name,
      ...c.metrics,
    })),
  };

  const result = await aiRequest({
    config: aiConfig,
    systemPrompt,
    userPrompt: `以下是 benchmark 测试结果数据：\n${JSON.stringify(dataPayload, null, 2)}`,
    temperature: 0.5,
    maxTokens: 2048,
  });

  return { ...base, narrative: result };
}

// ---------------------------------------------------------------------------
// Template text extraction helper
// ---------------------------------------------------------------------------

function extractTemplateText(section: unknown): string {
  if (typeof section === "string") {
    return section;
  }

  if (Array.isArray(section)) {
    const texts: string[] = [];
    for (const item of section) {
      if (typeof item === "string") {
        texts.push(item);
      } else if (isPlainObject(item) && typeof item.content === "string") {
        texts.push(item.content);
      } else if (isPlainObject(item) && Array.isArray(item.content)) {
        for (const part of item.content) {
          if (isPlainObject(part) && typeof part.text === "string") {
            texts.push(part.text);
          }
        }
      }
    }
    return texts.join("\n");
  }

  if (isPlainObject(section)) {
    if (typeof section.content === "string") {
      return section.content;
    }
    if (Array.isArray(section.messages)) {
      return extractTemplateText(section.messages);
    }
  }

  return "";
}

// ---------------------------------------------------------------------------
// Nested value setter for dot-path slots
// ---------------------------------------------------------------------------

function setNestedValue(
  obj: Record<string, unknown>,
  path: string,
  value: string,
): void {
  // Simple key (no dots) — set directly
  if (!path.includes(".")) {
    obj[path] = value;
    return;
  }

  const parts = path.split(".");
  let current: Record<string, unknown> = obj;

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i]!;
    if (!isPlainObject(current[part])) {
      current[part] = {};
    }
    current = current[part] as Record<string, unknown>;
  }

  const lastPart = parts[parts.length - 1]!;
  current[lastPart] = value;
}
