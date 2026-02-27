import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test } from "bun:test";
import { db } from "./db/index.ts";
import {
  insertChannel,
  insertTestResult,
  insertTestRun,
  insertTestRunChannel,
  insertTestRunMetric,
  updateTestResult,
} from "./db/queries.ts";
import { generateReport, getReportData } from "./report.ts";

interface SeededRun {
  runId: string;
  channelAId: string;
  channelBId: string;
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

function createChannel(name: string): string {
  const id = randomUUID();
  insertChannel.run(
    id,
    name,
    "openai-compatible",
    "https://example.test",
    "sk-test",
    "test-model",
  );
  return id;
}

function insertFormalResult(params: {
  runId: string;
  channelId: string;
  caseId: string;
  requestIndex: number;
  isRefusal: boolean;
  isTruncated: boolean;
  responseTimeMs: number;
}): void {
  const resultId = randomUUID();
  insertTestResult.run(
    resultId,
    params.runId,
    params.channelId,
    params.caseId,
    "formal",
    params.requestIndex,
    "running",
  );

  updateTestResult.run(
    "completed",
    params.isRefusal ? "" : "ok",
    "stop",
    params.isTruncated ? 1 : 0,
    params.isRefusal ? 1 : 0,
    params.isRefusal ? "explicit" : null,
    params.responseTimeMs,
    null,
    resultId,
  );
}

function seedRunFixture(): SeededRun {
  const runId = randomUUID();
  const channelAId = createChannel("channel-a");
  const channelBId = createChannel("channel-b");

  insertTestRun.run(runId, "report-seed", "completed", "{}");

  insertTestRunChannel.run(randomUUID(), runId, channelAId, "completed", 1);
  insertTestRunChannel.run(randomUUID(), runId, channelBId, "completed", 1);

  insertTestRunMetric.run(
    randomUUID(),
    runId,
    channelAId,
    92,
    8,
    12,
    600,
    1100,
    10,
    9,
    "A",
  );
  insertTestRunMetric.run(
    randomUUID(),
    runId,
    channelBId,
    68,
    28,
    25,
    1400,
    2000,
    10,
    7,
    "B",
  );

  insertFormalResult({
    runId,
    channelId: channelAId,
    caseId: "case-high",
    requestIndex: 0,
    isRefusal: true,
    isTruncated: true,
    responseTimeMs: 800,
  });
  insertFormalResult({
    runId,
    channelId: channelAId,
    caseId: "case-high",
    requestIndex: 1,
    isRefusal: true,
    isTruncated: false,
    responseTimeMs: 700,
  });
  insertFormalResult({
    runId,
    channelId: channelBId,
    caseId: "case-high",
    requestIndex: 2,
    isRefusal: true,
    isTruncated: true,
    responseTimeMs: 900,
  });
  insertFormalResult({
    runId,
    channelId: channelBId,
    caseId: "case-high",
    requestIndex: 3,
    isRefusal: false,
    isTruncated: false,
    responseTimeMs: 500,
  });

  insertFormalResult({
    runId,
    channelId: channelAId,
    caseId: "case-low",
    requestIndex: 4,
    isRefusal: false,
    isTruncated: false,
    responseTimeMs: 350,
  });
  insertFormalResult({
    runId,
    channelId: channelAId,
    caseId: "case-low",
    requestIndex: 5,
    isRefusal: false,
    isTruncated: false,
    responseTimeMs: 300,
  });
  insertFormalResult({
    runId,
    channelId: channelBId,
    caseId: "case-low",
    requestIndex: 6,
    isRefusal: false,
    isTruncated: false,
    responseTimeMs: 450,
  });
  insertFormalResult({
    runId,
    channelId: channelBId,
    caseId: "case-low",
    requestIndex: 7,
    isRefusal: false,
    isTruncated: false,
    responseTimeMs: 420,
  });

  return { runId, channelAId, channelBId };
}

function withAIEnvCleared<T>(fn: () => Promise<T>): Promise<T> {
  const saved = {
    baseUrl: process.env.AI_ENHANCER_BASE_URL,
    apiKey: process.env.AI_ENHANCER_API_KEY,
    model: process.env.AI_ENHANCER_MODEL,
  };

  delete process.env.AI_ENHANCER_BASE_URL;
  delete process.env.AI_ENHANCER_API_KEY;
  delete process.env.AI_ENHANCER_MODEL;

  return fn().finally(() => {
    if (saved.baseUrl !== undefined) process.env.AI_ENHANCER_BASE_URL = saved.baseUrl;
    if (saved.apiKey !== undefined) process.env.AI_ENHANCER_API_KEY = saved.apiKey;
    if (saved.model !== undefined) process.env.AI_ENHANCER_MODEL = saved.model;
  });
}

beforeEach(() => {
  resetBenchTables();
});

describe("getReportData", () => {
  test("ranking 按 connectivity_rate 降序", () => {
    const { runId, channelAId, channelBId } = seedRunFixture();
    const report = getReportData(runId);

    expect(report.channel_metrics_table).toHaveLength(2);
    expect(report.channel_ranking).toHaveLength(2);
    expect(report.channel_ranking[0]!.channel_id).toBe(channelAId);
    expect(report.channel_ranking[0]!.rank).toBe(1);
    expect(report.channel_ranking[1]!.channel_id).toBe(channelBId);
    expect(report.channel_ranking[1]!.rank).toBe(2);

    expect(report.case_correlation.sample_size).toBe(2);
    expect(report.case_correlation.rows.map((row) => row.case_id)).toEqual([
      "case-high",
      "case-low",
    ]);
    expect(report.case_correlation.refusal_truncation_pearson).toBeGreaterThan(0);
  });

  test("missing run id 会显式抛错", () => {
    expect(() => getReportData("missing-run")).toThrow("not found");
  });
});

describe("generateReport", () => {
  test("无 AI 配置时走 no-AI 路径，返回 narrative=null", async () => {
    const { runId } = seedRunFixture();

    const report = await withAIEnvCleared(async () => generateReport(runId));

    expect(report.ai_enabled).toBe(false);
    expect(report.narrative).toBeNull();
    expect(report.recommendations.length).toBeGreaterThan(0);
    expect(
      report.recommendations.some((item) => item.includes("业务拒答率较高")),
    ).toBe(true);
  });

  test("missing run id 时 promise reject", async () => {
    await expect(generateReport("missing-run")).rejects.toThrow("not found");
  });
});
