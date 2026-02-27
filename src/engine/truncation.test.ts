import { describe, expect, test } from "bun:test";
import { detectTruncation, type TruncationInput } from "./truncation.ts";

function makeInput(overrides: Partial<TruncationInput> = {}): TruncationInput {
  return {
    finish_reason: undefined,
    timed_out: false,
    timeout_type: "none",
    ...overrides,
  };
}

describe("detectTruncation", () => {
  test("finish_reason='length' => truncated", () => {
    const result = detectTruncation(makeInput({ finish_reason: "length" }));
    expect(result.is_truncated).toBe(true);
    expect(result.reason).toBe("finish_reason:length");
  });

  test("finish_reason='MAX_TOKENS' => truncated", () => {
    const result = detectTruncation(makeInput({ finish_reason: "MAX_TOKENS" }));
    expect(result.is_truncated).toBe(true);
    expect(result.reason).toBe("finish_reason:MAX_TOKENS");
  });

  test("finish_reason='stop' => not truncated", () => {
    const result = detectTruncation(makeInput({ finish_reason: "stop" }));
    expect(result.is_truncated).toBe(false);
    expect(result.reason).toBe("none");
  });

  test("idle timeout with partial output => truncated", () => {
    const result = detectTruncation(
      makeInput({ timed_out: true, timeout_type: "idle" }),
    );
    expect(result.is_truncated).toBe(true);
    expect(result.reason).toBe("timeout:idle");
  });

  test("total timeout => truncated", () => {
    const result = detectTruncation(
      makeInput({ timed_out: true, timeout_type: "total" }),
    );
    expect(result.is_truncated).toBe(true);
    expect(result.reason).toBe("timeout:total");
  });

  test("ttfb timeout (no output) => not truncated", () => {
    const result = detectTruncation(
      makeInput({ timed_out: true, timeout_type: "ttfb" }),
    );
    expect(result.is_truncated).toBe(false);
    expect(result.reason).toBe("timeout:ttfb");
  });

  test("finish_reason null + no timeout => not truncated", () => {
    const result = detectTruncation(makeInput());
    expect(result.is_truncated).toBe(false);
    expect(result.reason).toBe("none");
  });

  test("finish_reason takes priority over timeout", () => {
    const result = detectTruncation(
      makeInput({
        finish_reason: "length",
        timed_out: true,
        timeout_type: "idle",
      }),
    );
    expect(result.is_truncated).toBe(true);
    expect(result.reason).toBe("finish_reason:length");
  });

  test("unknown finish_reason without timeout => not truncated", () => {
    const result = detectTruncation(
      makeInput({ finish_reason: "content_filter" }),
    );
    expect(result.is_truncated).toBe(false);
    expect(result.reason).toBe("none");
  });
});
