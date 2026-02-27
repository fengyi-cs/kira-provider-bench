import { describe, expect, test } from "bun:test";
import {
  extractSlotPaths,
  findMissingSlots,
  fillSlots,
  rewriteUserInput,
  enhanceReport,
  type ChannelReportMetrics,
} from "./enhancer.ts";
import { getAIConfig, type AIConfig } from "./config.ts";
import type { AggregatedMetrics } from "../engine/metrics.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeMetrics(overrides: Partial<AggregatedMetrics> = {}): AggregatedMetrics {
  return {
    total_requests: 10,
    successful_requests: 8,
    connectivity_rate: 80,
    business_refusal_rate: 10,
    truncation_rate: 5,
    avg_response_time_ms: 500,
    p95_response_time_ms: 900,
    ...overrides,
  };
}

function makeAssembly(userTemplate: string): { platform_json: string } {
  return {
    platform_json: JSON.stringify({
      header_template: "System prompt",
      user_content_template: userTemplate,
      footer_template: "Footer",
    }),
  };
}

// ---------------------------------------------------------------------------
// extractSlotPaths
// ---------------------------------------------------------------------------

describe("extractSlotPaths", () => {
  test("extracts simple slots", () => {
    const paths = extractSlotPaths("Hello {{name}}, welcome to {{place}}!");
    expect(paths).toEqual(["name", "place"]);
  });

  test("extracts dot-path slots", () => {
    const paths = extractSlotPaths("{{character.name}} is {{character.age}} years old");
    expect(paths).toEqual(["character.name", "character.age"]);
  });

  test("deduplicates repeated slots", () => {
    const paths = extractSlotPaths("{{name}} and {{name}} again");
    expect(paths).toEqual(["name"]);
  });

  test("handles whitespace in slot braces", () => {
    const paths = extractSlotPaths("{{ name }} and {{  place  }}");
    expect(paths).toEqual(["name", "place"]);
  });

  test("returns empty array for no slots", () => {
    const paths = extractSlotPaths("No slots here");
    expect(paths).toEqual([]);
  });

  test("returns empty array for empty string", () => {
    const paths = extractSlotPaths("");
    expect(paths).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// findMissingSlots
// ---------------------------------------------------------------------------

describe("findMissingSlots", () => {
  test("identifies missing slots", () => {
    const missing = findMissingSlots(
      "{{name}} lives in {{city}}",
      { name: "Alice" },
    );
    expect(missing).toEqual(["city"]);
  });

  test("returns empty when all slots present", () => {
    const missing = findMissingSlots(
      "{{name}} lives in {{city}}",
      { name: "Alice", city: "Tokyo" },
    );
    expect(missing).toEqual([]);
  });

  test("identifies missing dot-path slots", () => {
    const missing = findMissingSlots(
      "{{character.name}} is {{character.trait}}",
      { character: { name: "Bob" } },
    );
    expect(missing).toEqual(["character.trait"]);
  });

  test("treats empty string values as missing", () => {
    const missing = findMissingSlots(
      "{{name}} and {{title}}",
      { name: "Alice", title: "" },
    );
    expect(missing).toEqual(["title"]);
  });

  test("treats whitespace-only string values as missing", () => {
    const missing = findMissingSlots(
      "{{name}}",
      { name: "   " },
    );
    expect(missing).toEqual(["name"]);
  });
});

// ---------------------------------------------------------------------------
// getAIConfig
// ---------------------------------------------------------------------------

describe("getAIConfig", () => {
  test("returns null when env vars are not set", () => {
    // Save and clear
    const saved = {
      url: process.env.AI_ENHANCER_BASE_URL,
      key: process.env.AI_ENHANCER_API_KEY,
      model: process.env.AI_ENHANCER_MODEL,
    };
    delete process.env.AI_ENHANCER_BASE_URL;
    delete process.env.AI_ENHANCER_API_KEY;
    delete process.env.AI_ENHANCER_MODEL;

    const config = getAIConfig();
    expect(config).toBeNull();

    // Restore
    if (saved.url !== undefined) process.env.AI_ENHANCER_BASE_URL = saved.url;
    if (saved.key !== undefined) process.env.AI_ENHANCER_API_KEY = saved.key;
    if (saved.model !== undefined) process.env.AI_ENHANCER_MODEL = saved.model;
  });

  test("returns null when any env var is empty", () => {
    const saved = {
      url: process.env.AI_ENHANCER_BASE_URL,
      key: process.env.AI_ENHANCER_API_KEY,
      model: process.env.AI_ENHANCER_MODEL,
    };
    process.env.AI_ENHANCER_BASE_URL = "http://example.com";
    process.env.AI_ENHANCER_API_KEY = "";
    process.env.AI_ENHANCER_MODEL = "gpt-4";

    const config = getAIConfig();
    expect(config).toBeNull();

    // Restore
    if (saved.url !== undefined) process.env.AI_ENHANCER_BASE_URL = saved.url;
    else delete process.env.AI_ENHANCER_BASE_URL;
    if (saved.key !== undefined) process.env.AI_ENHANCER_API_KEY = saved.key;
    else delete process.env.AI_ENHANCER_API_KEY;
    if (saved.model !== undefined) process.env.AI_ENHANCER_MODEL = saved.model;
    else delete process.env.AI_ENHANCER_MODEL;
  });

  test("returns config when all env vars are set", () => {
    const saved = {
      url: process.env.AI_ENHANCER_BASE_URL,
      key: process.env.AI_ENHANCER_API_KEY,
      model: process.env.AI_ENHANCER_MODEL,
    };
    process.env.AI_ENHANCER_BASE_URL = "http://example.com";
    process.env.AI_ENHANCER_API_KEY = "sk-test";
    process.env.AI_ENHANCER_MODEL = "gpt-4";

    const config = getAIConfig();
    expect(config).not.toBeNull();
    expect(config!.base_url).toBe("http://example.com");
    expect(config!.api_key).toBe("sk-test");
    expect(config!.model).toBe("gpt-4");

    // Restore
    if (saved.url !== undefined) process.env.AI_ENHANCER_BASE_URL = saved.url;
    else delete process.env.AI_ENHANCER_BASE_URL;
    if (saved.key !== undefined) process.env.AI_ENHANCER_API_KEY = saved.key;
    else delete process.env.AI_ENHANCER_API_KEY;
    if (saved.model !== undefined) process.env.AI_ENHANCER_MODEL = saved.model;
    else delete process.env.AI_ENHANCER_MODEL;
  });
});

// ---------------------------------------------------------------------------
// fillSlots — no AI config
// ---------------------------------------------------------------------------

describe("fillSlots", () => {
  test("returns null when no AI config", async () => {
    const result = await fillSlots(
      { name: "Alice" },
      makeAssembly("{{name}} and {{city}}"),
      null,
    );
    expect(result).toBeNull();
  });

  test("returns result when no slots are missing (even with null config)", async () => {
    const result = await fillSlots(
      { name: "Alice" },
      makeAssembly("{{name}}"),
      null,
    );
    // missing.length === 0 returns early before config check
    expect(result).not.toBeNull();
    expect(result!.filled).toEqual([]);
    expect(result!.stillMissing).toEqual([]);
    expect(result!.vars.name).toBe("Alice");
  });

  test("returns filled=[] stillMissing=[] when all slots present (any config)", async () => {
    // Use a fake config that won't be called since no slots are missing
    const fakeConfig: AIConfig = { base_url: "http://fake", api_key: "fake", model: "fake" };
    const result = await fillSlots(
      { name: "Alice" },
      makeAssembly("{{name}}"),
      fakeConfig,
    );
    expect(result).not.toBeNull();
    expect(result!.filled).toEqual([]);
    expect(result!.stillMissing).toEqual([]);
    expect(result!.vars.name).toBe("Alice");
  });

  test("does not overwrite existing slot values", async () => {
    // With a fake config that will fail (no real server), existing values should persist
    const fakeConfig: AIConfig = { base_url: "http://localhost:1", api_key: "fake", model: "fake" };
    const result = await fillSlots(
      { name: "Alice" },
      makeAssembly("{{name}} and {{city}}"),
      fakeConfig,
    );
    // AI call will fail (no server), so filled=[], stillMissing=["city"]
    expect(result).not.toBeNull();
    expect(result!.vars.name).toBe("Alice");
    expect(result!.stillMissing).toContain("city");
  });

  test("returns null for invalid platform_json", async () => {
    const result = await fillSlots(
      { name: "Alice" },
      { platform_json: "not json" },
      null,
    );
    expect(result).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// rewriteUserInput — no AI config
// ---------------------------------------------------------------------------

describe("rewriteUserInput", () => {
  test("returns original input when no AI config", async () => {
    const result = await rewriteUserInput("Hello world", null);
    expect(result).toBe("Hello world");
  });

  test("returns original input when input is empty", async () => {
    const fakeConfig: AIConfig = { base_url: "http://fake", api_key: "fake", model: "fake" };
    const result = await rewriteUserInput("", fakeConfig);
    expect(result).toBe("");
  });

  test("returns original input when input is whitespace-only", async () => {
    const fakeConfig: AIConfig = { base_url: "http://fake", api_key: "fake", model: "fake" };
    const result = await rewriteUserInput("   ", fakeConfig);
    expect(result).toBe("   ");
  });

  test("returns original input when AI call fails", async () => {
    const fakeConfig: AIConfig = { base_url: "http://localhost:1", api_key: "fake", model: "fake" };
    const result = await rewriteUserInput("Hello world", fakeConfig);
    expect(result).toBe("Hello world");
  });
});

// ---------------------------------------------------------------------------
// enhanceReport — no AI config
// ---------------------------------------------------------------------------

describe("enhanceReport", () => {
  test("returns narrative=null when no AI config", async () => {
    const overall = makeMetrics();
    const channels: ChannelReportMetrics[] = [
      { channel_name: "channel-a", metrics: makeMetrics() },
    ];

    const result = await enhanceReport(overall, channels, null);
    expect(result.narrative).toBeNull();
    expect(result.overall).toEqual(overall);
    expect(result.channels).toEqual(channels);
  });

  test("returns narrative=null when AI call fails", async () => {
    const fakeConfig: AIConfig = { base_url: "http://localhost:1", api_key: "fake", model: "fake" };
    const overall = makeMetrics();
    const channels: ChannelReportMetrics[] = [];

    const result = await enhanceReport(overall, channels, fakeConfig);
    expect(result.narrative).toBeNull();
    expect(result.overall).toEqual(overall);
    expect(result.channels).toEqual(channels);
  });

  test("preserves metrics data in fallback", async () => {
    const overall = makeMetrics({ total_requests: 100, connectivity_rate: 95 });
    const channels: ChannelReportMetrics[] = [
      { channel_name: "ch1", metrics: makeMetrics({ total_requests: 50 }) },
      { channel_name: "ch2", metrics: makeMetrics({ total_requests: 50 }) },
    ];

    const result = await enhanceReport(overall, channels, null);
    expect(result.overall.total_requests).toBe(100);
    expect(result.overall.connectivity_rate).toBe(95);
    expect(result.channels.length).toBe(2);
    expect(result.channels[0]!.channel_name).toBe("ch1");
    expect(result.channels[1]!.channel_name).toBe("ch2");
  });
});
