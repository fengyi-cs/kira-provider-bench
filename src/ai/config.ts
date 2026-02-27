/**
 * AI 增强模块配置
 *
 * 独立于被测通道（channels），从环境变量读取。
 * 无配置时返回 null，调用方据此优雅跳过 AI 增强。
 */

export interface AIConfig {
  base_url: string;
  api_key: string;
  model: string;
}

/**
 * 从环境变量读取 AI 增强配置。
 *
 * 需要同时设置以下环境变量：
 * - AI_ENHANCER_BASE_URL
 * - AI_ENHANCER_API_KEY
 * - AI_ENHANCER_MODEL（可选，默认为 gemini-2.5-flash）
 *
 * base_url 或 api_key 缺失则返回 null（优雅跳过）。
 */
export function getAIConfig(): AIConfig | null {
  const base_url = process.env.AI_ENHANCER_BASE_URL?.trim() ?? "";
  const api_key = process.env.AI_ENHANCER_API_KEY?.trim() ?? "";
  const model = process.env.AI_ENHANCER_MODEL?.trim() || "gemini-2.5-flash";

  if (!base_url || !api_key) {
    return null;
  }

  return { base_url, api_key, model };
}
