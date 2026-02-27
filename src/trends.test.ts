import { describe, test, expect, beforeAll } from "bun:test";
import { getChannelTrends, getComparativeView } from "./trends.ts";
import { db } from "./db/index.ts";
import { randomUUID } from "node:crypto";

describe("trends module", () => {
  let testChannelId: string;
  let testRunId1: string;
  let testRunId2: string;
  let testRunId3: string;

  beforeAll(() => {
    // 创建测试渠道
    testChannelId = randomUUID();
    db.prepare(
      `INSERT INTO channels (id, name, provider_name, base_url, api_key, model) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(testChannelId, "test-channel", "test-provider", "https://test.com", "key", "model");

    // 创建三个测试 run，配置和样本量不同
    testRunId1 = randomUUID();
    testRunId2 = randomUUID();
    testRunId3 = randomUUID();

    const config1 = JSON.stringify({
      precheckCount: 2,
      testCount: 10,
      skipOnPrecheckFail: false,
      requestTimeout: 60,
      concurrentRequests: 3,
      retryOnFailure: false,
      retryCount: 0,
    });

    const config2 = JSON.stringify({
      precheckCount: 2,
      testCount: 20, // 测试次数变化
      skipOnPrecheckFail: false,
      requestTimeout: 60,
      concurrentRequests: 3,
      retryOnFailure: false,
      retryCount: 0,
    });

    const config3 = JSON.stringify({
      precheckCount: 2,
      testCount: 20,
      skipOnPrecheckFail: false,
      requestTimeout: 90, // 超时变化
      concurrentRequests: 5, // 并发变化
      retryOnFailure: false,
      retryCount: 0,
    });

    // 插入 test_runs（时间倒序：run3 最新，run1 最旧）
    db.prepare(
      `INSERT INTO test_runs (id, name, status, config_json, created_at, completed_at) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      testRunId1,
      "run-1",
      "completed",
      config1,
      "2026-02-25T10:00:00.000Z",
      "2026-02-25T10:05:00.000Z"
    );

    db.prepare(
      `INSERT INTO test_runs (id, name, status, config_json, created_at, completed_at) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      testRunId2,
      "run-2",
      "completed",
      config2,
      "2026-02-25T11:00:00.000Z",
      "2026-02-25T11:05:00.000Z"
    );

    db.prepare(
      `INSERT INTO test_runs (id, name, status, config_json, created_at, completed_at) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      testRunId3,
      "run-3",
      "completed",
      config3,
      "2026-02-25T12:00:00.000Z",
      "2026-02-25T12:05:00.000Z"
    );

    // 插入 test_run_metrics
    // run1: 10 requests
    db.prepare(
      `INSERT INTO test_run_metrics (id, test_run_id, channel_id, connectivity_rate, business_refusal_rate, truncation_rate, avg_response_time_ms, p95_response_time_ms, total_requests, successful_requests, config_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      randomUUID(),
      testRunId1,
      testChannelId,
      100,
      0,
      0,
      500,
      600,
      10,
      10,
      "预检 2 次 | 测试 10 次 | 并发 3 | 超时 60s"
    );

    // run2: 20 requests（样本量翻倍，差异 100% > 50%）
    db.prepare(
      `INSERT INTO test_run_metrics (id, test_run_id, channel_id, connectivity_rate, business_refusal_rate, truncation_rate, avg_response_time_ms, p95_response_time_ms, total_requests, successful_requests, config_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      randomUUID(),
      testRunId2,
      testChannelId,
      100,
      0,
      0,
      480,
      580,
      20,
      20,
      "预检 2 次 | 测试 20 次 | 并发 3 | 超时 60s"
    );

    // run3: 20 requests（样本量与 run2 相同，无警告）
    db.prepare(
      `INSERT INTO test_run_metrics (id, test_run_id, channel_id, connectivity_rate, business_refusal_rate, truncation_rate, avg_response_time_ms, p95_response_time_ms, total_requests, successful_requests, config_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      randomUUID(),
      testRunId3,
      testChannelId,
      100,
      0,
      0,
      450,
      550,
      20,
      20,
      "预检 2 次 | 测试 20 次 | 并发 5 | 超时 90s"
    );
  });

  test("getChannelTrends returns trends with config_diff", () => {
    const trends = getChannelTrends(testChannelId, 10);

    expect(trends.length).toBe(3);

    // 最新的 run3
    expect(trends[0]!.run_name).toBe("run-3");
    expect(trends[0]!.config_diff).toBe("超时: 60 → 90 | 并发: 3 → 5");

    // run2
    expect(trends[1]!.run_name).toBe("run-2");
    expect(trends[1]!.config_diff).toBe("测试次数: 10 → 20");

    // 最旧的 run1（无前一个 run）
    expect(trends[2]!.run_name).toBe("run-1");
    expect(trends[2]!.config_diff).toBeNull();
  });

  test("getChannelTrends adds sample size warnings when diff > 50%", () => {
    const trends = getChannelTrends(testChannelId, 10);

    // run3: 20 requests，前一个 run2 也是 20，差异 0%，无警告
    expect(trends[0]!.warnings).toBeUndefined();

    // run2: 20 requests，前一个 run1 是 10，差异 100% > 50%，有警告
    expect(trends[1]!.warnings).toBeDefined();
    expect(trends[1]!.warnings!.length).toBe(1);
    expect(trends[1]!.warnings![0]).toContain("样本量差异 100%");
    expect(trends[1]!.warnings![0]).toContain("当前 20");
    expect(trends[1]!.warnings![0]).toContain("上次 10");

    // run1: 最旧的 run，无前一个 run，无警告
    expect(trends[2]!.warnings).toBeUndefined();
  });

  test("getComparativeView returns multi-channel data", () => {
    const result = getComparativeView([testChannelId], 10);

    expect(result.length).toBe(1);
    expect(result[0]!.channel_id).toBe(testChannelId);
    expect(result[0]!.channel_name).toBe("test-channel");
    expect(result[0]!.trends.length).toBe(3);
  });

  test("getComparativeView handles empty channel list", () => {
    const result = getComparativeView([], 10);
    expect(result.length).toBe(0);
  });

  test("getComparativeView handles non-existent channel", () => {
    const fakeId = randomUUID();
    const result = getComparativeView([fakeId], 10);

    expect(result.length).toBe(1);
    expect(result[0]!.channel_id).toBe(fakeId);
    expect(result[0]!.channel_name).toBe(fakeId); // 不存在时使用 ID 作为名称
    expect(result[0]!.trends.length).toBe(0);
  });

  test("limit parameter is clamped to [1, 100]", () => {
    const trends1 = getChannelTrends(testChannelId, 0);
    expect(trends1.length).toBeGreaterThan(0); // 至少返回 1 条

    const trends2 = getChannelTrends(testChannelId, 200);
    expect(trends2.length).toBeLessThanOrEqual(100); // 最多 100 条
  });
});
