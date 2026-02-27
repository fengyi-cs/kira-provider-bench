import {
  getChannel,
  getTestRun,
  listTestResultsByRun,
  listTestRunChannels,
  listTestRunMetricsByRun,
} from "./db/queries.ts";
import { getAIConfig } from "./ai/config.ts";
import {
  enhanceReport,
  type ChannelReportMetrics,
} from "./ai/enhancer.ts";
import type { AggregatedMetrics } from "./engine/metrics.ts";

interface TestRunRow {
  id: string;
  name: string;
  status: string;
  config_json: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

interface TestRunChannelRow {
  test_run_id: string;
  channel_id: string;
  status: string;
  precheck_passed: number;
}

interface TestRunMetricRow {
  test_run_id: string;
  channel_id: string;
  connectivity_rate: number | null;
  business_refusal_rate: number | null;
  truncation_rate: number | null;
  avg_response_time_ms: number | null;
  p95_response_time_ms: number | null;
  total_requests: number;
  successful_requests: number;
  config_summary: string;
}

interface TestResultRow {
  test_run_id: string;
  channel_id: string;
  case_id: string;
  phase: string;
  status: string;
  is_refusal: number;
  is_truncated: number;
  response_time_ms: number | null;
}

export interface ReportOverview {
  test_run_id: string;
  test_run_name: string;
  test_run_status: string;
  created_at: string;
  completed_at: string | null;
  total_channels: number;
  total_formal_requests: number;
  successful_formal_requests: number;
  connectivity_rate: number;
  business_refusal_rate: number;
  truncation_rate: number;
  avg_response_time_ms: number;
  p95_response_time_ms: number;
}

export interface ChannelMetricsRow {
  channel_id: string;
  channel_name: string;
  status: string;
  precheck_passed: boolean;
  connectivity_rate: number;
  business_refusal_rate: number;
  truncation_rate: number;
  avg_response_time_ms: number;
  p95_response_time_ms: number;
  total_requests: number;
  successful_requests: number;
}

export interface ChannelRankingEntry {
  rank: number;
  channel_id: string;
  channel_name: string;
  connectivity_rate: number;
  successful_requests: number;
  total_requests: number;
}

export interface CaseCorrelationRow {
  case_id: string;
  total_requests: number;
  refusal_count: number;
  truncation_count: number;
  co_occurrence_count: number;
  refusal_rate: number;
  truncation_rate: number;
}

export interface CaseCorrelationReport {
  sample_size: number;
  refusal_truncation_pearson: number;
  rows: CaseCorrelationRow[];
}

export interface ReportData {
  test_run: {
    id: string;
    name: string;
    status: string;
    config_json: string;
    started_at: string | null;
    completed_at: string | null;
    created_at: string;
  };
  overview: ReportOverview;
  channel_metrics_table: ChannelMetricsRow[];
  channel_ranking: ChannelRankingEntry[];
  case_correlation: CaseCorrelationReport;
}

export interface FullReport extends ReportData {
  ai_enabled: boolean;
  narrative: string | null;
  recommendations: string[];
}

interface CaseAggregate {
  total_requests: number;
  refusal_count: number;
  truncation_count: number;
  co_occurrence_count: number;
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toInt(value: unknown, fallback = 0): number {
  return Math.trunc(toNumber(value, fallback));
}

function toBoolean(value: unknown): boolean {
  return toInt(value, 0) === 1;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function percentile95(sortedValues: number[]): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0]!;

  const index = (sortedValues.length - 1) * 0.95;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sortedValues[lower]!;

  const weight = index - lower;
  return sortedValues[lower]! + weight * (sortedValues[upper]! - sortedValues[lower]!);
}

function pearsonCorrelation(x: number[], y: number[]): number {
  if (x.length !== y.length || x.length < 2) return 0;

  const count = x.length;
  const meanX = x.reduce((sum, v) => sum + v, 0) / count;
  const meanY = y.reduce((sum, v) => sum + v, 0) / count;

  let covariance = 0;
  let varianceX = 0;
  let varianceY = 0;

  for (let i = 0; i < count; i++) {
    const dx = x[i]! - meanX;
    const dy = y[i]! - meanY;
    covariance += dx * dy;
    varianceX += dx * dx;
    varianceY += dy * dy;
  }

  if (varianceX === 0 || varianceY === 0) return 0;
  return covariance / Math.sqrt(varianceX * varianceY);
}

function weightedAverage(
  rows: ChannelMetricsRow[],
  valueSelector: (row: ChannelMetricsRow) => number,
  weightSelector: (row: ChannelMetricsRow) => number,
): number {
  let weightedSum = 0;
  let totalWeight = 0;

  for (const row of rows) {
    const weight = weightSelector(row);
    if (weight <= 0) continue;
    weightedSum += valueSelector(row) * weight;
    totalWeight += weight;
  }

  if (totalWeight === 0) return 0;
  return weightedSum / totalWeight;
}

function ensureTestRunExists(testRunId: string): TestRunRow {
  const run = getTestRun.get(testRunId) as TestRunRow | undefined;
  if (!run) {
    throw new Error(`Test run with id '${testRunId}' not found`);
  }
  return run;
}

function buildChannelMetricsTable(
  testRunId: string,
): ChannelMetricsRow[] {
  const runChannels = listTestRunChannels.all(testRunId) as TestRunChannelRow[];
  const runMetrics = listTestRunMetricsByRun.all(testRunId) as TestRunMetricRow[];

  const channelState = new Map<string, TestRunChannelRow>();
  for (const row of runChannels) {
    channelState.set(row.channel_id, row);
  }

  const metricByChannel = new Map<string, TestRunMetricRow>();
  for (const row of runMetrics) {
    metricByChannel.set(row.channel_id, row);
  }

  const channelIds = new Set<string>([
    ...runChannels.map((row) => row.channel_id),
    ...runMetrics.map((row) => row.channel_id),
  ]);

  const table: ChannelMetricsRow[] = [];
  for (const channelId of channelIds) {
    const state = channelState.get(channelId);
    const metric = metricByChannel.get(channelId);
    const channel = getChannel.get(channelId) as { name: string } | undefined;

    table.push({
      channel_id: channelId,
      channel_name: channel?.name ?? channelId,
      status: state?.status ?? "unknown",
      precheck_passed: toBoolean(state?.precheck_passed),
      connectivity_rate: round2(toNumber(metric?.connectivity_rate, 0)),
      business_refusal_rate: round2(toNumber(metric?.business_refusal_rate, 0)),
      truncation_rate: round2(toNumber(metric?.truncation_rate, 0)),
      avg_response_time_ms: round2(toNumber(metric?.avg_response_time_ms, 0)),
      p95_response_time_ms: round2(toNumber(metric?.p95_response_time_ms, 0)),
      total_requests: toInt(metric?.total_requests, 0),
      successful_requests: toInt(metric?.successful_requests, 0),
    });
  }

  table.sort((a, b) => a.channel_name.localeCompare(b.channel_name));
  return table;
}

function buildCaseCorrelation(results: TestResultRow[]): CaseCorrelationReport {
  const formalResults = results.filter((row) => row.phase === "formal");
  const byCase = new Map<string, CaseAggregate>();

  for (const row of formalResults) {
    const aggregate = byCase.get(row.case_id) ?? {
      total_requests: 0,
      refusal_count: 0,
      truncation_count: 0,
      co_occurrence_count: 0,
    };

    const isRefusal = toBoolean(row.is_refusal);
    const isTruncated = toBoolean(row.is_truncated);
    aggregate.total_requests += 1;
    if (isRefusal) aggregate.refusal_count += 1;
    if (isTruncated) aggregate.truncation_count += 1;
    if (isRefusal && isTruncated) aggregate.co_occurrence_count += 1;

    byCase.set(row.case_id, aggregate);
  }

  const rows: CaseCorrelationRow[] = [];
  for (const [caseId, aggregate] of byCase) {
    rows.push({
      case_id: caseId,
      total_requests: aggregate.total_requests,
      refusal_count: aggregate.refusal_count,
      truncation_count: aggregate.truncation_count,
      co_occurrence_count: aggregate.co_occurrence_count,
      refusal_rate:
        aggregate.total_requests > 0
          ? round2((aggregate.refusal_count / aggregate.total_requests) * 100)
          : 0,
      truncation_rate:
        aggregate.total_requests > 0
          ? round2((aggregate.truncation_count / aggregate.total_requests) * 100)
          : 0,
    });
  }

  rows.sort((a, b) => a.case_id.localeCompare(b.case_id));
  const refusalRates = rows.map((row) => row.refusal_rate);
  const truncationRates = rows.map((row) => row.truncation_rate);

  return {
    sample_size: rows.length,
    refusal_truncation_pearson: round4(pearsonCorrelation(refusalRates, truncationRates)),
    rows,
  };
}

function buildOverview(
  run: TestRunRow,
  channelMetricsTable: ChannelMetricsRow[],
  results: TestResultRow[],
): ReportOverview {
  const totalFormalRequests = channelMetricsTable.reduce(
    (sum, row) => sum + row.total_requests,
    0,
  );
  const successfulFormalRequests = channelMetricsTable.reduce(
    (sum, row) => sum + row.successful_requests,
    0,
  );

  const successfulTimes = results
    .filter((row) => row.phase === "formal" && !toBoolean(row.is_refusal))
    .map((row) => toNumber(row.response_time_ms, 0))
    .filter((time) => time > 0)
    .sort((a, b) => a - b);

  return {
    test_run_id: run.id,
    test_run_name: run.name,
    test_run_status: run.status,
    created_at: run.created_at,
    completed_at: run.completed_at,
    total_channels: channelMetricsTable.length,
    total_formal_requests: totalFormalRequests,
    successful_formal_requests: successfulFormalRequests,
    connectivity_rate: round2(
      weightedAverage(
        channelMetricsTable,
        (row) => row.connectivity_rate,
        (row) => row.total_requests,
      ),
    ),
    business_refusal_rate: round2(
      weightedAverage(
        channelMetricsTable,
        (row) => row.business_refusal_rate,
        (row) => row.total_requests,
      ),
    ),
    truncation_rate: round2(
      weightedAverage(
        channelMetricsTable,
        (row) => row.truncation_rate,
        (row) => row.successful_requests,
      ),
    ),
    avg_response_time_ms: round2(
      weightedAverage(
        channelMetricsTable,
        (row) => row.avg_response_time_ms,
        (row) => row.successful_requests,
      ),
    ),
    p95_response_time_ms: round2(percentile95(successfulTimes)),
  };
}

function buildChannelRanking(rows: ChannelMetricsRow[]): ChannelRankingEntry[] {
  const sorted = [...rows].sort((a, b) => {
    if (b.connectivity_rate !== a.connectivity_rate) {
      return b.connectivity_rate - a.connectivity_rate;
    }
    if (b.successful_requests !== a.successful_requests) {
      return b.successful_requests - a.successful_requests;
    }
    if (a.avg_response_time_ms !== b.avg_response_time_ms) {
      return a.avg_response_time_ms - b.avg_response_time_ms;
    }
    return a.channel_name.localeCompare(b.channel_name);
  });

  return sorted.map((row, index) => ({
    rank: index + 1,
    channel_id: row.channel_id,
    channel_name: row.channel_name,
    connectivity_rate: row.connectivity_rate,
    successful_requests: row.successful_requests,
    total_requests: row.total_requests,
  }));
}

function buildRecommendations(data: ReportData): string[] {
  const output: string[] = [];
  const hasHighRefusalChannel = data.channel_metrics_table.some(
    (row) => row.business_refusal_rate > 20,
  );

  if (data.overview.connectivity_rate < 80) {
    output.push("整体连通率偏低，建议先排查低排名通道的 API 可用性与配额。",);
  }
  if (data.overview.business_refusal_rate > 20 || hasHighRefusalChannel) {
    output.push("业务拒答率较高，建议复核提示词策略与敏感场景输入分布。",);
  }
  if (data.overview.truncation_rate > 15) {
    output.push("截断率偏高，建议提高输出上限或拆分长上下文请求。",);
  }
  if (data.overview.avg_response_time_ms > 1500) {
    output.push("平均响应时间偏慢，建议评估模型规格、网络链路与并发配置。",);
  }

  if (data.case_correlation.refusal_truncation_pearson > 0.6) {
    output.push("拒答率与截断率在 case 维度呈明显正相关，建议优先治理高拒答用例。",);
  }

  if (data.channel_ranking.length >= 2) {
    const best = data.channel_ranking[0]!;
    const second = data.channel_ranking[1]!;
    const gap = best.connectivity_rate - second.connectivity_rate;
    if (gap >= 10) {
      output.push(
        `通道表现差异明显，建议优先使用 ${best.channel_name} 并排查其余通道配置差异。`,
      );
    }
  }

  if (output.length === 0) {
    output.push("当前指标整体稳定，建议持续观测趋势并定期回归关键用例。",);
  }

  return output;
}

function toAggregatedMetrics(overview: ReportOverview): AggregatedMetrics {
  return {
    total_requests: overview.total_formal_requests,
    successful_requests: overview.successful_formal_requests,
    connectivity_rate: overview.connectivity_rate,
    business_refusal_rate: overview.business_refusal_rate,
    truncation_rate: overview.truncation_rate,
    avg_response_time_ms: overview.avg_response_time_ms,
    p95_response_time_ms: overview.p95_response_time_ms,
  };
}

export function getReportData(testRunId: string): ReportData {
  const run = ensureTestRunExists(testRunId);
  const results = listTestResultsByRun.all(testRunId) as TestResultRow[];
  const channelMetricsTable = buildChannelMetricsTable(testRunId);

  return {
    test_run: {
      id: run.id,
      name: run.name,
      status: run.status,
      config_json: run.config_json,
      started_at: run.started_at,
      completed_at: run.completed_at,
      created_at: run.created_at,
    },
    overview: buildOverview(run, channelMetricsTable, results),
    channel_metrics_table: channelMetricsTable,
    channel_ranking: buildChannelRanking(channelMetricsTable),
    case_correlation: buildCaseCorrelation(results),
  };
}

export async function generateReport(testRunId: string): Promise<FullReport> {
  const data = getReportData(testRunId);
  const aiConfig = getAIConfig();

  const channelMetrics: ChannelReportMetrics[] = data.channel_metrics_table.map((row) => ({
    channel_name: row.channel_name,
    metrics: {
      total_requests: row.total_requests,
      successful_requests: row.successful_requests,
      connectivity_rate: row.connectivity_rate,
      business_refusal_rate: row.business_refusal_rate,
      truncation_rate: row.truncation_rate,
      avg_response_time_ms: row.avg_response_time_ms,
      p95_response_time_ms: row.p95_response_time_ms,
    },
  }));

  const enhanced = await enhanceReport(
    toAggregatedMetrics(data.overview),
    channelMetrics,
    aiConfig,
  );

  return {
    ...data,
    ai_enabled: aiConfig !== null,
    narrative: enhanced.narrative,
    recommendations: buildRecommendations(data),
  };
}
