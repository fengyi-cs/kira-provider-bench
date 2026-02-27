export type ModelProvider = "openai-compatible" | "anthropic" | "openrouter" | "gemini";

export interface DiscoverModelsInput {
  base_url: string;
  api_key: string;
  provider_name?: string;
}

export interface DiscoveredModel {
  id: string;
  label: string;
}

export interface DiscoverModelsResult {
  provider: ModelProvider;
  models: DiscoveredModel[];
  attemptedProviders: ModelProvider[];
  warnings: string[];
}

interface ProviderAttemptResult {
  provider: ModelProvider;
  models: DiscoveredModel[];
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, "");
}

function stripVersionSuffix(baseUrl: string): string {
  return normalizeBaseUrl(baseUrl).replace(/\/(v1|v1beta|v1alpha)$/i, "");
}

function normalizeOpenRouterBase(baseUrl: string): string {
  return normalizeBaseUrl(baseUrl)
    .replace(/\/api\/v1$/i, "")
    .replace(/\/v1$/i, "");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function uniqueModels(models: DiscoveredModel[]): DiscoveredModel[] {
  const seen = new Set<string>();
  const unique: DiscoveredModel[] = [];
  for (const model of models) {
    if (seen.has(model.id)) continue;
    seen.add(model.id);
    unique.push(model);
  }
  return unique.sort((a, b) => a.id.localeCompare(b.id));
}

function parseOpenAIStyleModels(payload: unknown): DiscoveredModel[] {
  const root = asRecord(payload);
  if (!root) return [];
  const rows = asArray(root.data);
  const models: DiscoveredModel[] = [];
  for (const row of rows) {
    const record = asRecord(row);
    if (!record) continue;
    const id = asString(record.id) ?? asString(record.name);
    if (!id) continue;
    const label = asString(record.display_name) ?? asString(record.name) ?? id;
    models.push({ id, label });
  }
  return uniqueModels(models);
}

function parseGeminiModels(payload: unknown): DiscoveredModel[] {
  const root = asRecord(payload);
  if (!root) return [];
  const rows = asArray(root.models);
  const models: DiscoveredModel[] = [];
  for (const row of rows) {
    const record = asRecord(row);
    if (!record) continue;
    const methods = asArray(record.supportedGenerationMethods).filter((m) => typeof m === "string");
    if (methods.length > 0 && !methods.includes("generateContent") && !methods.includes("streamGenerateContent")) {
      continue;
    }
    const rawName = asString(record.name);
    if (!rawName) continue;
    const id = rawName.replace(/^models\//, "");
    const label = asString(record.displayName) ?? id;
    models.push({ id, label });
  }
  return uniqueModels(models);
}

async function fetchJson(url: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(url, init);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Model discovery request failed (${response.status}): ${body.slice(0, 500)}`);
  }
  return response.json();
}

async function discoverOpenAICompatible(baseUrl: string, apiKey: string): Promise<ProviderAttemptResult> {
  const url = `${stripVersionSuffix(baseUrl)}/v1/models`;
  const payload = await fetchJson(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });
  return { provider: "openai-compatible", models: parseOpenAIStyleModels(payload) };
}

async function discoverAnthropic(baseUrl: string, apiKey: string): Promise<ProviderAttemptResult> {
  const url = `${stripVersionSuffix(baseUrl)}/v1/models`;
  const payload = await fetchJson(url, {
    method: "GET",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      Accept: "application/json",
    },
  });
  return { provider: "anthropic", models: parseOpenAIStyleModels(payload) };
}

async function discoverOpenRouter(baseUrl: string, apiKey: string): Promise<ProviderAttemptResult> {
  const url = `${normalizeOpenRouterBase(baseUrl)}/api/v1/models`;
  const payload = await fetchJson(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });
  return { provider: "openrouter", models: parseOpenAIStyleModels(payload) };
}

async function discoverGemini(baseUrl: string, apiKey: string): Promise<ProviderAttemptResult> {
  const normalizedBase = stripVersionSuffix(baseUrl);
  const urls = [
    `${normalizedBase}/v1beta/models?key=${encodeURIComponent(apiKey)}`,
    `${normalizedBase}/v1/models?key=${encodeURIComponent(apiKey)}`,
  ];

  let lastError: Error | null = null;
  for (const url of urls) {
    try {
      const payload = await fetchJson(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
      });
      return { provider: "gemini", models: parseGeminiModels(payload) };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw lastError ?? new Error("Gemini model discovery failed");
}

function detectProvider(baseUrl: string, providerName?: string): ModelProvider {
  const source = `${providerName ?? ""} ${baseUrl}`.toLowerCase();
  if (source.includes("anthropic") || source.includes("claude")) return "anthropic";
  if (source.includes("openrouter")) return "openrouter";
  if (source.includes("gemini") || source.includes("google") || source.includes("generativelanguage")) return "gemini";
  return "openai-compatible";
}

function orderedProviders(primary: ModelProvider): ModelProvider[] {
  const all: ModelProvider[] = ["openai-compatible", "anthropic", "openrouter", "gemini"];
  return [primary, ...all.filter((item) => item !== primary)];
}

export async function discoverModels(input: DiscoverModelsInput): Promise<DiscoverModelsResult> {
  const baseUrl = input.base_url?.trim();
  const apiKey = input.api_key?.trim();

  if (!baseUrl) throw new Error("base_url is required");
  if (!apiKey) throw new Error("api_key is required");

  const primary = detectProvider(baseUrl, input.provider_name);
  const attempts = orderedProviders(primary);

  const warnings: string[] = [];
  for (const provider of attempts) {
    try {
      let result: ProviderAttemptResult;
      if (provider === "openai-compatible") {
        result = await discoverOpenAICompatible(baseUrl, apiKey);
      } else if (provider === "anthropic") {
        result = await discoverAnthropic(baseUrl, apiKey);
      } else if (provider === "openrouter") {
        result = await discoverOpenRouter(baseUrl, apiKey);
      } else {
        result = await discoverGemini(baseUrl, apiKey);
      }

      if (result.models.length > 0) {
        return {
          provider,
          models: result.models,
          attemptedProviders: attempts,
          warnings,
        };
      }

      warnings.push(`Provider ${provider} returned an empty model list`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      warnings.push(`Provider ${provider} failed: ${message}`);
    }
  }

  return {
    provider: primary,
    models: [],
    attemptedProviders: attempts,
    warnings,
  };
}
