import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Assembly } from "../assemblies.ts";
import type { TestCase } from "../cases.ts";
import type { Channel } from "../channels.ts";
import { db } from "../db/index.ts";
import { getChannel, insertChannel } from "../db/queries.ts";
import type { TestConfig } from "../test-config.ts";
import { runTestSuite, type ProgressEvent } from "./orchestrator.ts";

const ORIGINAL_FETCH = globalThis.fetch;

function setFetchMock(
  handler: (
    input: Parameters<typeof fetch>[0],
    init?: Parameters<typeof fetch>[1],
  ) => Promise<Response>,
): void {
  const mockFetch = Object.assign(
    (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
      handler(input, init),
    ORIGINAL_FETCH,
  ) as typeof fetch;
  globalThis.fetch = mockFetch;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resetBenchTables(): void {
  db.exec(`
    DELETE FROM test_run_metrics;
    DELETE FROM test_results;
    DELETE FROM test_run_channels;
    DELETE FROM test_runs;
    DELETE FROM test_cases;
    DELETE FROM assemblies;
    DELETE FROM channels;
  `);
}

function createAssemblyFixture(): Assembly {
  return {
    id: randomUUID(),
    name: "demo-assembly",
    version: "1.0.0",
    platform_json: JSON.stringify({
      header_template: "System",
      user_content_template: "{{user_input}}",
      footer_template: "Footer",
    }),
    created_at: new Date().toISOString(),
  };
}

function createCaseFixture(caseId: string): TestCase {
  return {
    id: randomUUID(),
    case_id: caseId,
    suite: "default",
    assembly_id: "unused-in-orchestrator",
    vars: "{}",
    user_input: `input-${caseId}`,
    created_at: new Date().toISOString(),
  };
}

function createChannelFixture(name: string): Channel {
  const id = randomUUID();
  insertChannel.run(
    id,
    name,
    "openai-compatible",
    "https://example.test",
    "sk-test",
    "test-model",
  );

  const channel = getChannel.get(id) as Channel | null;
  if (!channel) {
    throw new Error("failed to create channel fixture");
  }
  return channel;
}

function createConfig(overrides: Partial<TestConfig> = {}): TestConfig {
  return {
    precheckCount: 1,
    testCount: 1,
    skipOnPrecheckFail: true,
    requestTimeout: 5,
    concurrentRequests: 1,
    retryOnFailure: false,
    retryCount: 0,
    ...overrides,
  };
}

function createSSETextResponse(params: {
  text: string;
  delayMs?: number;
  onDone?: () => void;
}): Response {
  const encoder = new TextEncoder();
  const events: string[] = [];

  if (params.text.length > 0) {
    events.push(`data: ${JSON.stringify({ choices: [{ delta: { content: params.text } }] })}\n\n`);
  }
  events.push(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n`);
  events.push("data: [DONE]\n\n");

  let done = false;
  const markDone = () => {
    if (done) return;
    done = true;
    params.onDone?.();
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        if ((params.delayMs ?? 0) > 0) {
          await delay(params.delayMs ?? 0);
        }

        for (const event of events) {
          controller.enqueue(encoder.encode(event));
        }
        controller.close();
      } finally {
        markDone();
      }
    },
    cancel() {
      markDone();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
    },
  });
}

beforeEach(() => {
  resetBenchTables();
});

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
});

describe("runTestSuite", () => {
  test("precheck all fail + skipOnPrecheckFail=true 时跳过正式阶段", async () => {
    const channel = createChannelFixture("channel-skip");
    const cases = [createCaseFixture("case-a"), createCaseFixture("case-b")];
    const assembly = createAssemblyFixture();
    const config = createConfig({
      precheckCount: 3,
      testCount: 5,
      skipOnPrecheckFail: true,
      concurrentRequests: 2,
    });

    const progressEvents: ProgressEvent[] = [];

    setFetchMock(async () => createSSETextResponse({ text: "" }));

    const run = await runTestSuite(
      [channel],
      cases,
      assembly,
      config,
      (event) => progressEvents.push(event),
    );

    expect(run.status).toBe("completed");
    expect(run.channel_summaries).toHaveLength(1);
    expect(run.channel_summaries[0]!.precheck_passed).toBe(false);
    expect(run.channel_summaries[0]!.formal_completed).toBe(0);

    const channelRow = db
      .prepare("SELECT status, precheck_passed FROM test_run_channels WHERE test_run_id = ?")
      .get(run.test_run_id) as { status: string; precheck_passed: number };
    expect(channelRow.status).toBe("skipped");
    expect(channelRow.precheck_passed).toBe(0);

    const resultRows = db
      .prepare("SELECT phase, status, is_refusal FROM test_results WHERE test_run_id = ?")
      .all(run.test_run_id) as Array<{ phase: string; status: string; is_refusal: number }>;
    expect(resultRows).toHaveLength(3);
    expect(resultRows.every((row) => row.phase === "precheck")).toBe(true);
    expect(resultRows.every((row) => row.is_refusal === 1)).toBe(true);

    const metricRow = db
      .prepare("SELECT total_requests, successful_requests FROM test_run_metrics WHERE test_run_id = ?")
      .get(run.test_run_id) as { total_requests: number; successful_requests: number };
    expect(metricRow.total_requests).toBe(0);
    expect(metricRow.successful_requests).toBe(0);

    expect(progressEvents).toHaveLength(3);
    expect(progressEvents.every((event) => event.phase === "precheck")).toBe(true);
  });

  test("正式阶段遵守每渠道并发上限", async () => {
    const channel = createChannelFixture("channel-concurrency");
    const cases = [createCaseFixture("case-a"), createCaseFixture("case-b")];
    const assembly = createAssemblyFixture();
    const config = createConfig({
      precheckCount: 1,
      testCount: 6,
      skipOnPrecheckFail: false,
      concurrentRequests: 2,
    });

    let active = 0;
    let maxActive = 0;

    setFetchMock(async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      return createSSETextResponse({
        text: "ok",
        delayMs: 30,
        onDone: () => {
          active -= 1;
        },
      });
    });

    const run = await runTestSuite([channel], cases, assembly, config);
    expect(run.channel_summaries[0]!.formal_completed).toBe(6);
    expect(maxActive).toBeLessThanOrEqual(2);

    const metricRow = db
      .prepare("SELECT total_requests FROM test_run_metrics WHERE test_run_id = ?")
      .get(run.test_run_id) as { total_requests: number };
    expect(metricRow.total_requests).toBe(6);
  });

  test("每次请求完成都会触发进度回调，字段完整", async () => {
    const channel = createChannelFixture("channel-progress");
    const cases = [createCaseFixture("case-a"), createCaseFixture("case-b")];
    const assembly = createAssemblyFixture();
    const config = createConfig({
      precheckCount: 2,
      testCount: 3,
      skipOnPrecheckFail: false,
      concurrentRequests: 1,
    });

    const events: ProgressEvent[] = [];

    setFetchMock(async () => createSSETextResponse({ text: "hello" }));

    await runTestSuite([channel], cases, assembly, config, (event) => {
      events.push(event);
    });

    expect(events).toHaveLength(5);
    expect(events.filter((event) => event.phase === "precheck")).toHaveLength(2);
    expect(events.filter((event) => event.phase === "formal")).toHaveLength(3);

    for (const event of events) {
      expect(event.channel_name).toBe("channel-progress");
      expect(event.current).toBeGreaterThanOrEqual(1);
      expect(event.current).toBeLessThanOrEqual(event.total);
      expect(event.last_result_summary.case_id.length).toBeGreaterThan(0);
      expect(["completed", "error"]).toContain(event.last_result_summary.status);
      expect(typeof event.last_result_summary.is_truncated).toBe("boolean");
      expect(typeof event.last_result_summary.is_refusal).toBe("boolean");
      expect(typeof event.last_result_summary.response_time_ms).toBe("number");
      if (event.last_result_summary.error_message !== null) {
        expect(event.last_result_summary.error_message.length).toBeGreaterThan(0);
      }
    }
  });

  test("写库完整：test_run/test_results/test_run_metrics 全链路落库", async () => {
    const channels = [
      createChannelFixture("channel-a"),
      createChannelFixture("channel-b"),
    ];
    const cases = [createCaseFixture("case-a"), createCaseFixture("case-b")];
    const assembly = createAssemblyFixture();
    const config = createConfig({
      precheckCount: 1,
      testCount: 2,
      skipOnPrecheckFail: false,
      concurrentRequests: 1,
    });

    setFetchMock(async () => createSSETextResponse({ text: "ok" }));

    const run = await runTestSuite(channels, cases, assembly, config);

    const runRow = db.prepare("SELECT status, completed_at, config_json FROM test_runs WHERE id = ?").get(
      run.test_run_id,
    ) as { status: string; completed_at: string | null; config_json: string };
    expect(runRow.status).toBe("completed");
    expect(runRow.completed_at).not.toBeNull();

    const parsedConfig = JSON.parse(runRow.config_json) as {
      channel_ids: string[];
      case_ids: string[];
    };
    expect(parsedConfig.channel_ids).toHaveLength(2);
    expect(parsedConfig.case_ids).toHaveLength(2);

    const runChannels = db
      .prepare("SELECT status FROM test_run_channels WHERE test_run_id = ?")
      .all(run.test_run_id) as Array<{ status: string }>;
    expect(runChannels).toHaveLength(2);
    expect(runChannels.every((row) => row.status === "completed")).toBe(true);

    const resultRows = db
      .prepare(
        "SELECT phase, status, response_text, response_time_ms, is_refusal, is_truncated FROM test_results WHERE test_run_id = ?",
      )
      .all(run.test_run_id) as Array<{
      phase: string;
      status: string;
      response_text: string | null;
      response_time_ms: number | null;
      is_refusal: number;
      is_truncated: number;
    }>;

    expect(resultRows).toHaveLength(6);
    expect(resultRows.some((row) => row.phase === "precheck")).toBe(true);
    expect(resultRows.some((row) => row.phase === "formal")).toBe(true);
    expect(resultRows.every((row) => row.status === "completed")).toBe(true);
    expect(resultRows.every((row) => row.response_text !== null)).toBe(true);
    expect(resultRows.every((row) => row.response_time_ms !== null)).toBe(true);
    expect(resultRows.every((row) => row.is_refusal === 0)).toBe(true);

    const metricRows = db
      .prepare("SELECT channel_id, total_requests, successful_requests FROM test_run_metrics WHERE test_run_id = ?")
      .all(run.test_run_id) as Array<{
      channel_id: string;
      total_requests: number;
      successful_requests: number;
    }>;
    expect(metricRows).toHaveLength(2);
    expect(metricRows.every((row) => row.total_requests === 2)).toBe(true);
    expect(metricRows.every((row) => row.successful_requests === 2)).toBe(true);
  });

  test("每次请求都会随机选取 case（可复现序列）", async () => {
    const channel = createChannelFixture("channel-random");
    const cases = [createCaseFixture("case-a"), createCaseFixture("case-b")];
    const assembly = createAssemblyFixture();
    const config = createConfig({
      precheckCount: 2,
      testCount: 2,
      skipOnPrecheckFail: false,
      concurrentRequests: 1,
    });

    const sequence = [0.1, 0.9, 0.2, 0.8];
    const originalRandom = Math.random;
    let index = 0;
    Math.random = () => {
      const value = sequence[index];
      index += 1;
      return value ?? 0;
    };

    try {
      setFetchMock(async () => createSSETextResponse({ text: "ok" }));

      const run = await runTestSuite([channel], cases, assembly, config);
      const rows = db
        .prepare("SELECT phase, request_index, case_id FROM test_results WHERE test_run_id = ?")
        .all(run.test_run_id) as Array<{ phase: string; request_index: number; case_id: string }>;

      const precheckCaseIds = rows
        .filter((row) => row.phase === "precheck")
        .sort((a, b) => a.request_index - b.request_index)
        .map((row) => row.case_id);
      const formalCaseIds = rows
        .filter((row) => row.phase === "formal")
        .sort((a, b) => a.request_index - b.request_index)
        .map((row) => row.case_id);

      expect(precheckCaseIds).toEqual(["case-a", "case-b"]);
      expect(formalCaseIds).toEqual(["case-a", "case-b"]);
    } finally {
      Math.random = originalRandom;
    }
  });
});
