import { describe, expect, test } from "bun:test";
import {
  calculateMetrics,
  calculatePerCaseMetrics,
  type MetricInput,
} from "./metrics.ts";

function makeInput(overrides: Partial<MetricInput> = {}): MetricInput {
  return {
    case_id: "case-1",
    response_time_ms: 500,
    is_refusal: false,
    refusal_type: null,
    is_truncated: false,
    error: false,
    text: "Hello world",
    ...overrides,
  };
}

describe("calculateMetrics", () => {
  test("empty results => zeroed metrics", () => {
    const m = calculateMetrics([]);
    expect(m.total_requests).toBe(0);
    expect(m.successful_requests).toBe(0);
    expect(m.connectivity_rate).toBe(0);
    expect(m.business_refusal_rate).toBe(0);
    expect(m.truncation_rate).toBe(0);
    expect(m.avg_response_time_ms).toBe(0);
    expect(m.p95_response_time_ms).toBe(0);
  });

  test("all-success scenario", () => {
    const results: MetricInput[] = [
      makeInput({ response_time_ms: 100 }),
      makeInput({ response_time_ms: 200 }),
      makeInput({ response_time_ms: 300 }),
      makeInput({ response_time_ms: 400 }),
      makeInput({ response_time_ms: 500 }),
    ];
    const m = calculateMetrics(results);
    expect(m.total_requests).toBe(5);
    expect(m.successful_requests).toBe(5);
    expect(m.connectivity_rate).toBe(100);
    expect(m.business_refusal_rate).toBe(0);
    expect(m.truncation_rate).toBe(0);
    expect(m.avg_response_time_ms).toBe(300);
    // P95 of [100,200,300,400,500]: index = 4*0.95 = 3.8
    // lower=3 (400), upper=4 (500), weight=0.8 => 400 + 0.8*100 = 480
    expect(m.p95_response_time_ms).toBe(480);
  });

  test("mixed scenario: some refusals and truncations", () => {
    const results: MetricInput[] = [
      // 2 successful normal
      makeInput({ case_id: "a", response_time_ms: 100 }),
      makeInput({ case_id: "b", response_time_ms: 200 }),
      // 1 explicit refusal
      makeInput({
        case_id: "c",
        is_refusal: true,
        refusal_type: "explicit",
        text: "I cannot generate this",
        response_time_ms: 50,
      }),
      // 1 empty refusal
      makeInput({
        case_id: "d",
        is_refusal: true,
        refusal_type: "empty",
        text: "",
        response_time_ms: 30,
      }),
      // 1 successful but truncated
      makeInput({
        case_id: "e",
        is_truncated: true,
        response_time_ms: 300,
      }),
    ];
    const m = calculateMetrics(results);
    expect(m.total_requests).toBe(5);
    expect(m.successful_requests).toBe(3); // 2 normal + 1 truncated
    // connectivity_rate = valid non-empty / total = 3/5 * 100 = 60
    expect(m.connectivity_rate).toBe(60);
    // business_refusal_rate = 2/5 * 100 = 40
    expect(m.business_refusal_rate).toBe(40);
    // truncation_rate = 1/3 * 100 = 33.33
    expect(m.truncation_rate).toBe(33.33);
    // avg over successful [100, 200, 300] = 200
    expect(m.avg_response_time_ms).toBe(200);
  });

  test("all-failure scenario", () => {
    const results: MetricInput[] = [
      makeInput({
        is_refusal: true,
        refusal_type: "failure",
        error: true,
        text: "",
        response_time_ms: 10,
      }),
      makeInput({
        is_refusal: true,
        refusal_type: "failure",
        error: true,
        text: "",
        response_time_ms: 20,
      }),
      makeInput({
        is_refusal: true,
        refusal_type: "failure",
        error: true,
        text: "",
        response_time_ms: 30,
      }),
    ];
    const m = calculateMetrics(results);
    expect(m.total_requests).toBe(3);
    expect(m.successful_requests).toBe(0);
    expect(m.connectivity_rate).toBe(0);
    expect(m.business_refusal_rate).toBe(100);
    expect(m.truncation_rate).toBe(0); // no successful => 0
    expect(m.avg_response_time_ms).toBe(0);
    expect(m.p95_response_time_ms).toBe(0);
  });

  test('known P95 dataset', () => {
    // 20 results with response times 10, 20, 30, ..., 200
    const results: MetricInput[] = Array.from({ length: 20 }, (_, i) =>
      makeInput({ response_time_ms: (i + 1) * 10 }),
    );
    const m = calculateMetrics(results);
    expect(m.total_requests).toBe(20);
    expect(m.successful_requests).toBe(20);
    // P95: index = 19 * 0.95 = 18.05
    // lower=18 (190), upper=19 (200), weight=0.05 => 190 + 0.05*10 = 190.5
    expect(m.p95_response_time_ms).toBe(190.5);
    // avg = (10+20+...+200)/20 = 2100/20 = 105
    expect(m.avg_response_time_ms).toBe(105);
  });

  test('single result => P95 equals that value', () => {
    const m = calculateMetrics([makeInput({ response_time_ms: 42 })]);
    expect(m.p95_response_time_ms).toBe(42);
    expect(m.avg_response_time_ms).toBe(42);
  });

  test('percentages are rounded to 2 decimals', () => {
    // 3 results: 1 refusal => refusal_rate = 1/3*100 = 33.33...
    const results: MetricInput[] = [
      makeInput(),
      makeInput(),
      makeInput({
        is_refusal: true,
        refusal_type: "explicit",
        text: "I cannot generate",
      }),
    ];
    const m = calculateMetrics(results);
    expect(m.business_refusal_rate).toBe(33.33);
    expect(m.connectivity_rate).toBe(66.67);
  });
});

describe("calculatePerCaseMetrics", () => {
  test("empty results => empty array", () => {
    const result = calculatePerCaseMetrics([]);
    expect(result).toEqual([]);
  });

  test('groups by case_id and computes per-case metrics', () => {
    const results: MetricInput[] = [
      // case-1: 2 successful
      makeInput({ case_id: "case-1", response_time_ms: 100 }),
      makeInput({ case_id: "case-1", response_time_ms: 200 }),
      // case-2: 1 successful + 1 refusal
      makeInput({ case_id: "case-2", response_time_ms: 300 }),
      makeInput({
        case_id: "case-2",
        is_refusal: true,
        refusal_type: "empty",
        text: "",
        response_time_ms: 50,
      }),
    ];
    const perCase = calculatePerCaseMetrics(results);
    expect(perCase.length).toBe(2);

    const case1 = perCase.find((p) => p.case_id === "case-1");
    expect(case1).toBeDefined();
    expect(case1!.metrics.total_requests).toBe(2);
    expect(case1!.metrics.successful_requests).toBe(2);
    expect(case1!.metrics.connectivity_rate).toBe(100);
    expect(case1!.metrics.business_refusal_rate).toBe(0);
    expect(case1!.metrics.avg_response_time_ms).toBe(150);

    const case2 = perCase.find((p) => p.case_id === "case-2");
    expect(case2).toBeDefined();
    expect(case2!.metrics.total_requests).toBe(2);
    expect(case2!.metrics.successful_requests).toBe(1);
    expect(case2!.metrics.connectivity_rate).toBe(50);
    expect(case2!.metrics.business_refusal_rate).toBe(50);
    expect(case2!.metrics.avg_response_time_ms).toBe(300);
  });

  test('single case_id returns single entry', () => {
    const results: MetricInput[] = [
      makeInput({ case_id: "only-case", response_time_ms: 100 }),
      makeInput({ case_id: "only-case", response_time_ms: 200 }),
    ];
    const perCase = calculatePerCaseMetrics(results);
    expect(perCase.length).toBe(1);
    expect(perCase[0]!.case_id).toBe("only-case");
    expect(perCase[0]!.metrics.total_requests).toBe(2);
  });
});
