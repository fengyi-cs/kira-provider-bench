import type { TimeoutType } from "./requester.ts";

export interface TruncationInput {
  finish_reason?: string;
  timed_out: boolean;
  timeout_type: TimeoutType;
}

export interface TruncationResult {
  is_truncated: boolean;
  reason: string;
}

const TRUNCATION_FINISH_REASONS = new Set(["length", "MAX_TOKENS"]);

/**
 * Detect whether a request result was truncated.
 *
 * Two-path detection:
 * 1. finish_reason — "length" or "MAX_TOKENS" indicate the model hit its output limit.
 * 2. Timeout — idle and total timeouts mean partial output was interrupted;
 *    ttfb timeout means no output was ever produced (not truncation).
 */
export function detectTruncation(result: TruncationInput): TruncationResult {
  // Path 1: finish_reason signals output limit
  if (result.finish_reason && TRUNCATION_FINISH_REASONS.has(result.finish_reason)) {
    return {
      is_truncated: true,
      reason: `finish_reason:${result.finish_reason}`,
    };
  }

  // Path 2: timeout-based detection
  if (result.timed_out) {
    if (result.timeout_type === "idle") {
      return {
        is_truncated: true,
        reason: "timeout:idle",
      };
    }

    if (result.timeout_type === "total") {
      return {
        is_truncated: true,
        reason: "timeout:total",
      };
    }

    // ttfb timeout — no output was produced, not truncation
    if (result.timeout_type === "ttfb") {
      return {
        is_truncated: false,
        reason: "timeout:ttfb",
      };
    }
  }

  // No truncation detected
  return {
    is_truncated: false,
    reason: "none",
  };
}
