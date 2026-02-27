/**
 * 历史趋势数据层
 * 提供时间序列指标查询、多渠道对比、配置差异分析和样本量警告
 */

import { db } from "./db/index.ts";
import type { TestConfig } from "./test-config.ts";

export interface TrendDataPoint {
  id: string;
  test_run_id: string;
  channel_id: string;
  connectivity_rate: number;
  business_refusal_rate: number;
  truncation_rate: number;
  avg_response_time_ms: number;
  p95_response_time_ms: number;
  total_requests: number;
  successful_requests: number;
  config_summary: string;
  run_name: string;
  run_status: string;
  run_created_at: string;
  config_diff?: string | null;
  warnings?: string[];
}

export interface ComparativeViewEntry {
  channel_id: string;
  channel_name: string;
  trends: TrendDataPoint[];
}

/**
 * 获取单个渠道的历史趋势数据
 * @param channelId 渠道 ID
 * @param limit 返回记录数上限（默认 20，最大 100）
 * @returns 时间序列指标数组，按时间倒序
 */
export function getChannelTrends(channelId: string, limit = 20): TrendDataPoint[] {
  const clampedLimit = Math.min(Math.max(1, limit), 100);
  
  const query = `
    SELECT 
      m.*,
      r.name as run_name,
      r.status as run_status,
      r.created_at as run_created_at,
      r.config_json
    FROM test_run_metrics m
    JOIN test_runs r ON r.id = m.test_run_id
    WHERE m.channel_id = ?
    ORDER BY r.created_at DESC
    LIMIT ?
  `;
  
  const rows = db.prepare(query).all(channelId, clampedLimit) as Array<
    TrendDataPoint & { config_json: string }
  >;

  return addSampleSizeWarnings(enrichTrendsWithDiff(rows));
}

/**
 * 获取多渠道对比视图
 * @param channelIds 渠道 ID 数组
 * @param limit 每个渠道返回记录数上限（默认 20，最大 100）
 * @returns 多渠道对比数据
 */
export function getComparativeView(
  channelIds: string[],
  limit = 20
): ComparativeViewEntry[] {
  if (!channelIds.length) return [];

  const clampedLimit = Math.min(Math.max(1, limit), 100);

  // 获取渠道名称
  const channelNames = new Map<string, string>();
  const channelQuery = db.prepare(`SELECT id, name FROM channels WHERE id = ?`);
  for (const id of channelIds) {
    const row = channelQuery.get(id) as { id: string; name: string } | undefined;
    if (row) channelNames.set(id, row.name);
  }

  // 为每个渠道获取趋势数据
  const result: ComparativeViewEntry[] = [];
  for (const channelId of channelIds) {
    const trends = getChannelTrends(channelId, clampedLimit);
    result.push({
      channel_id: channelId,
      channel_name: channelNames.get(channelId) || channelId,
      trends: addSampleSizeWarnings(trends),
    });
  }

  return result;
}

/**
 * 为趋势数据添加配置差异摘要
 * 对比相邻 run 的 config_json，生成可读的差异描述
 */
function enrichTrendsWithDiff(
  rows: Array<TrendDataPoint & { config_json: string }>
): TrendDataPoint[] {
  const result: TrendDataPoint[] = [];

  for (let i = 0; i < rows.length; i++) {
    const current = rows[i]!;
    const prev = rows[i + 1];

    const point: TrendDataPoint = {
      id: current.id,
      test_run_id: current.test_run_id,
      channel_id: current.channel_id,
      connectivity_rate: current.connectivity_rate,
      business_refusal_rate: current.business_refusal_rate,
      truncation_rate: current.truncation_rate,
      avg_response_time_ms: current.avg_response_time_ms,
      p95_response_time_ms: current.p95_response_time_ms,
      total_requests: current.total_requests,
      successful_requests: current.successful_requests,
      config_summary: current.config_summary,
      run_name: current.run_name,
      run_status: current.run_status,
      run_created_at: current.run_created_at,
      config_diff: null,
    };

    if (prev) {
      point.config_diff = computeConfigDiff(
        JSON.parse(current.config_json),
        JSON.parse(prev.config_json)
      );
    }

    result.push(point);
  }

  return result;
}

/**
 * 计算两个配置对象的差异摘要
 * 仅返回有变化的字段，格式：字段名: 旧值 → 新值
 */
function computeConfigDiff(current: TestConfig, prev: TestConfig): string | null {
  const diffs: string[] = [];

  const keys: Array<keyof TestConfig> = [
    "precheckCount",
    "testCount",
    "skipOnPrecheckFail",
    "requestTimeout",
    "concurrentRequests",
    "retryOnFailure",
    "retryCount",
  ];

  const labels: Record<keyof TestConfig, string> = {
    precheckCount: "预检次数",
    testCount: "测试次数",
    skipOnPrecheckFail: "预检失败跳过",
    requestTimeout: "超时",
    concurrentRequests: "并发",
    retryOnFailure: "重试开关",
    retryCount: "重试次数",
  };

  for (const key of keys) {
    if (current[key] !== prev[key]) {
      diffs.push(`${labels[key]}: ${prev[key]} → ${current[key]}`);
    }
  }

  return diffs.length > 0 ? diffs.join(" | ") : null;
}

/**
 * 为趋势数据添加样本量差异警告
 * 当相邻 run 的 total_requests 差异 >50% 时生成警告
 */
function addSampleSizeWarnings(trends: TrendDataPoint[]): TrendDataPoint[] {
  for (let i = 0; i < trends.length - 1; i++) {
    const current = trends[i]!;
    const prev = trends[i + 1]!;

    const currentTotal = current.total_requests;
    const prevTotal = prev.total_requests;

    if (prevTotal === 0) continue;

    const diffRatio = Math.abs(currentTotal - prevTotal) / prevTotal;
    if (diffRatio > 0.5) {
      const diffPercent = Math.round(diffRatio * 100);
      const warning = `样本量差异 ${diffPercent}%（当前 ${currentTotal}，上次 ${prevTotal}），指标可比性降低`;
      
      if (!current.warnings) current.warnings = [];
      current.warnings.push(warning);
    }
  }

  return trends;
}
