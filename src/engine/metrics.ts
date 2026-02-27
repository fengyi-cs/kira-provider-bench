import type { RefusalType } from "./refusal.ts";

export interface MetricInput {
  case_id: string;
  response_time_ms: number;
  is_refusal: boolean;
  refusal_type: RefusalType | null;
  is_truncated: boolean;
  error?: boolean;
  text: string;
}

export interface AggregatedMetrics {
  total_requests: number;
  successful_requests: number;
  connectivity_rate: number;
  business_refusal_rate: number;
  truncation_rate: number;
  avg_response_time_ms: number;
  p95_response_time_ms: number;
}

export interface PerCaseMetrics {
  case_id: string;
  metrics: AggregatedMetrics;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function percentile95(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0]!;
  const index = (sorted.length - 1) * 0.95;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower]!;
  const weight = index - lower;
  return sorted[lower]! + weight * (sorted[upper]! - sorted[lower]!);
}

function isSuccessful(r: MetricInput): boolean {
  return !r.is_refusal;
}

function isValidNonEmpty(r: MetricInput): boolean {
  return !r.is_refusal && r.text.trim() !== "";
}

function isBusinessRefusal(r: MetricInput): boolean {
  return (
    r.refusal_type === "explicit" ||
    r.refusal_type === "empty" ||
    r.refusal_type === "failure"
  );
}

function computeMetrics(results: MetricInput[]): AggregatedMetrics {
  const total = results.length;

  if (total === 0) {
    return {
      total_requests: 0,
      successful_requests: 0,
      connectivity_rate: 0,
      business_refusal_rate: 0,
      truncation_rate: 0,
      avg_response_time_ms: 0,
      p95_response_time_ms: 0,
    };
  }

  const successful = results.filter(isSuccessful);
  const validNonEmpty = results.filter(isValidNonEmpty).length;
  const businessRefusals = results.filter(isBusinessRefusal).length;
  const truncated = successful.filter((r) => r.is_truncated).length;

  const successfulTimes = successful
    .map((r) => r.response_time_ms)
    .sort((a, b) => a - b);

  const avgTime =
    successfulTimes.length > 0
      ? successfulTimes.reduce((sum, t) => sum + t, 0) / successfulTimes.length
      : 0;

  return {
    total_requests: total,
    successful_requests: successful.length,
    connectivity_rate: round2((validNonEmpty / total) * 100),
    business_refusal_rate: round2((businessRefusals / total) * 100),
    truncation_rate:
      successful.length > 0
        ? round2((truncated / successful.length) * 100)
        : 0,
    avg_response_time_ms: round2(avgTime),
    p95_response_time_ms: round2(percentile95(successfulTimes)),
  };
}

/**
 * Calculate aggregated metrics across all results.
 *
 * Formulas:
 * - connectivity_rate = valid non-empty responses / total requests × 100
 * - business_refusal_rate = (explicit + empty + failure refusals) / total requests × 100
 * - truncation_rate = truncated responses / successful requests × 100
 * - avg/p95 response time over successful requests only
 */
export function calculateMetrics(results: MetricInput[]): AggregatedMetrics {
  return computeMetrics(results);
}

/**
 * Calculate metrics grouped by case_id.
 */
export function calculatePerCaseMetrics(
  results: MetricInput[],
): PerCaseMetrics[] {
  const grouped = new Map<string, MetricInput[]>();

  for (const r of results) {
    const existing = grouped.get(r.case_id);
    if (existing) {
      existing.push(r);
    } else {
      grouped.set(r.case_id, [r]);
    }
  }

  const output: PerCaseMetrics[] = [];
  for (const [case_id, group] of grouped) {
    output.push({ case_id, metrics: computeMetrics(group) });
  }

  return output;
}
