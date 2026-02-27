import { randomUUID } from "node:crypto";
import type { Assembly } from "../assemblies.ts";
import type { TestCase } from "../cases.ts";
import type { Channel } from "../channels.ts";
import {
  insertTestRun,
  updateTestRunStatus,
  insertTestRunChannel,
  updateTestRunChannel,
  insertTestResult,
  updateTestResult,
  insertTestRunMetric,
} from "../db/queries.ts";
import {
  configToSummary,
  validateConfig,
  type TestConfig,
} from "../test-config.ts";
import { calculateMetrics, type MetricInput } from "./metrics.ts";
import { buildMessages } from "./message-builder.ts";
import { sendChatRequest, type SendChatRequestResult } from "./requester.ts";
import { detectTruncation } from "./truncation.ts";
import { detectRefusal } from "./refusal.ts";

export type RunPhase = "precheck" | "formal";

export interface RequestSummary {
  case_id: string;
  status: "completed" | "error";
  is_truncated: boolean;
  is_refusal: boolean;
  refusal_type: "explicit" | "empty" | "failure" | null;
  response_time_ms: number;
  error_message: string | null;
}

export interface ProgressEvent {
  channel_name: string;
  phase: RunPhase;
  current: number;
  total: number;
  last_result_summary: RequestSummary;
}

export type ProgressCallback = (event: ProgressEvent) => void;

export interface ChannelRunSummary {
  channel_id: string;
  channel_name: string;
  precheck_passed: boolean;
  precheck_total: number;
  formal_total: number;
  formal_completed: number;
}

export interface RunTestSuiteResult {
  test_run_id: string;
  status: "completed" | "failed";
  channel_summaries: ChannelRunSummary[];
}

interface PlannedRequest {
  phase: RunPhase;
  request_index: number;
  test_case: TestCase;
}

interface ExecutedRequestResult extends MetricInput {
  status: "completed" | "error";
  finish_reason?: string;
  error_message: string | null;
}

class Semaphore {
  private permits: number;
  private readonly waiters: Array<() => void>;

  constructor(permits: number) {
    this.permits = Math.max(1, Math.floor(permits));
    this.waiters = [];
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits -= 1;
      return;
    }

    await new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
  }

  release(): void {
    const waiter = this.waiters.shift();
    if (waiter) {
      waiter();
      return;
    }

    this.permits += 1;
  }
}

function buildRequestPlan(
  cases: TestCase[],
  count: number,
  phase: RunPhase,
): PlannedRequest[] {
  const plan: PlannedRequest[] = [];
  for (let i = 0; i < count; i++) {
    const randomIndex = Math.floor(Math.random() * cases.length);
    const testCase = cases[randomIndex]!;
    plan.push({
      phase,
      request_index: i,
      test_case: testCase,
    });
  }
  return plan;
}

function toDBBoolean(value: boolean): number {
  return value ? 1 : 0;
}

function buildConfigSnapshot(
  channels: Channel[],
  cases: TestCase[],
  assembly: Assembly,
  config: TestConfig,
): string {
  return JSON.stringify({
    config,
    assembly_id: assembly.id,
    channel_ids: channels.map((item) => item.id),
    case_ids: cases.map((item) => item.case_id),
    created_at: new Date().toISOString(),
  });
}

function createRequestTimeoutMs(config: TestConfig): number {
  return Math.max(1, Math.floor(config.requestTimeout * 1000));
}

function emitProgress(
  onProgress: ProgressCallback | undefined,
  event: ProgressEvent,
): void {
  if (!onProgress) return;
  try {
    onProgress(event);
  } catch {
  }
}

async function runWithConcurrency<T>(
  items: T[],
  maxConcurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;

  const semaphore = new Semaphore(maxConcurrency);
  await Promise.all(
    items.map(async (item) => {
      await semaphore.acquire();
      try {
        await worker(item);
      } finally {
        semaphore.release();
      }
    }),
  );
}

function toRequestSummary(result: ExecutedRequestResult): RequestSummary {
  return {
    case_id: result.case_id,
    status: result.status,
    is_truncated: result.is_truncated,
    is_refusal: result.is_refusal,
    refusal_type: result.refusal_type,
    response_time_ms: result.response_time_ms,
    error_message: result.error_message,
  };
}

function isPrecheckPassed(result: ExecutedRequestResult): boolean {
  return result.status === "completed" && !result.is_refusal;
}

async function runPrecheckPhase(params: {
  test_run_id: string;
  channel: Channel;
  assembly: Assembly;
  config: TestConfig;
  precheckPlan: PlannedRequest[];
  onProgress?: ProgressCallback;
}): Promise<boolean> {
  let anyPassed = false;

  for (const request of params.precheckPlan) {
    const requestResult = await executeRequest({
      test_run_id: params.test_run_id,
      channel: params.channel,
      assembly: params.assembly,
      request,
      config: params.config,
    });

    if (isPrecheckPassed(requestResult)) {
      anyPassed = true;
    }

    emitProgress(params.onProgress, {
      channel_name: params.channel.name,
      phase: "precheck",
      current: request.request_index + 1,
      total: params.precheckPlan.length,
      last_result_summary: toRequestSummary(requestResult),
    });
  }

  return anyPassed;
}

async function runFormalPhase(params: {
  test_run_id: string;
  channel: Channel;
  assembly: Assembly;
  config: TestConfig;
  formalPlan: PlannedRequest[];
  onProgress?: ProgressCallback;
}): Promise<{ formal_results: MetricInput[]; completed: number }> {
  const formalResults: MetricInput[] = [];
  let formalCurrent = 0;

  await runWithConcurrency(params.formalPlan, params.config.concurrentRequests, async (request) => {
    const requestResult = await executeRequest({
      test_run_id: params.test_run_id,
      channel: params.channel,
      assembly: params.assembly,
      request,
      config: params.config,
    });

    formalResults.push(requestResult);
    formalCurrent += 1;

    emitProgress(params.onProgress, {
      channel_name: params.channel.name,
      phase: "formal",
      current: formalCurrent,
      total: params.formalPlan.length,
      last_result_summary: toRequestSummary(requestResult),
    });
  });

  return {
    formal_results: formalResults,
    completed: formalCurrent,
  };
}

async function sendWithRetries(
  channel: Channel,
  testCase: TestCase,
  assembly: Assembly,
  config: TestConfig,
): Promise<SendChatRequestResult> {
  const messages = buildMessages(assembly, testCase);
  const timeoutMs = createRequestTimeoutMs(config);
  const maxAttempts = config.retryOnFailure ? config.retryCount + 1 : 1;

  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await sendChatRequest(channel, messages, {
        timeouts: {
          ttfb_ms: timeoutMs,
          idle_ms: timeoutMs,
          total_ms: timeoutMs,
        },
      });
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Request failed with unknown error");
}

async function executeRequest(params: {
  test_run_id: string;
  channel: Channel;
  assembly: Assembly;
  request: PlannedRequest;
  config: TestConfig;
}): Promise<ExecutedRequestResult> {
  const resultId = randomUUID();
  insertTestResult.run(
    resultId,
    params.test_run_id,
    params.channel.id,
    params.request.test_case.case_id,
    params.request.phase,
    params.request.request_index,
    "running",
  );

  const startedAt = Date.now();
  let outcome: ExecutedRequestResult;

  try {
    const rawResult = await sendWithRetries(
      params.channel,
      params.request.test_case,
      params.assembly,
      params.config,
    );

    const truncation = detectTruncation({
      finish_reason: rawResult.finish_reason,
      timed_out: rawResult.timed_out,
      timeout_type: rawResult.timeout_type,
    });

    const refusal = detectRefusal({
      text: rawResult.text,
      timed_out: rawResult.timed_out,
      timeout_type: rawResult.timeout_type,
      error: false,
    });

    outcome = {
      case_id: params.request.test_case.case_id,
      response_time_ms: rawResult.response_time_ms,
      is_refusal: refusal.is_refusal,
      refusal_type: refusal.refusal_type,
      is_truncated: truncation.is_truncated,
      error: false,
      text: rawResult.text,
      status: "completed",
      finish_reason: rawResult.finish_reason,
      error_message: null,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const responseTime = Math.max(1, Date.now() - startedAt);

    const truncation = detectTruncation({
      finish_reason: undefined,
      timed_out: false,
      timeout_type: "none",
    });

    const refusal = detectRefusal({
      text: "",
      timed_out: false,
      timeout_type: "none",
      error: true,
    });

    outcome = {
      case_id: params.request.test_case.case_id,
      response_time_ms: responseTime,
      is_refusal: refusal.is_refusal,
      refusal_type: refusal.refusal_type,
      is_truncated: truncation.is_truncated,
      error: true,
      text: "",
      status: "error",
      finish_reason: undefined,
      error_message: errorMessage,
    };
  }

  updateTestResult.run(
    outcome.status,
    outcome.text,
    outcome.finish_reason ?? null,
    toDBBoolean(outcome.is_truncated),
    toDBBoolean(outcome.is_refusal),
    outcome.refusal_type,
    outcome.response_time_ms,
    outcome.error_message,
    resultId,
  );

  return outcome;
}

function persistChannelMetrics(params: {
  test_run_id: string;
  channel: Channel;
  metrics: ReturnType<typeof calculateMetrics>;
  config: TestConfig;
}): void {
  insertTestRunMetric.run(
    randomUUID(),
    params.test_run_id,
    params.channel.id,
    params.metrics.connectivity_rate,
    params.metrics.business_refusal_rate,
    params.metrics.truncation_rate,
    params.metrics.avg_response_time_ms,
    params.metrics.p95_response_time_ms,
    params.metrics.total_requests,
    params.metrics.successful_requests,
    configToSummary(params.config),
  );
}

async function runChannelSuite(params: {
  test_run_id: string;
  channel: Channel;
  cases: TestCase[];
  assembly: Assembly;
  config: TestConfig;
  onProgress?: ProgressCallback;
}): Promise<ChannelRunSummary> {
  const runChannelId = randomUUID();
  insertTestRunChannel.run(
    runChannelId,
    params.test_run_id,
    params.channel.id,
    "running",
    0,
  );

  const precheckPlan = buildRequestPlan(params.cases, params.config.precheckCount, "precheck");
  const formalPlan = buildRequestPlan(params.cases, params.config.testCount, "formal");
  let precheckPassed = false;

  try {
    precheckPassed = await runPrecheckPhase({
      test_run_id: params.test_run_id,
      channel: params.channel,
      assembly: params.assembly,
      config: params.config,
      precheckPlan,
      onProgress: params.onProgress,
    });

    if (!precheckPassed && params.config.skipOnPrecheckFail) {
      updateTestRunChannel.run("skipped", 0, runChannelId);
      persistChannelMetrics({
        test_run_id: params.test_run_id,
        channel: params.channel,
        metrics: calculateMetrics([]),
        config: params.config,
      });

      return {
        channel_id: params.channel.id,
        channel_name: params.channel.name,
        precheck_passed: false,
        precheck_total: precheckPlan.length,
        formal_total: formalPlan.length,
        formal_completed: 0,
      };
    }

    const formalExecution = await runFormalPhase({
      test_run_id: params.test_run_id,
      channel: params.channel,
      assembly: params.assembly,
      config: params.config,
      formalPlan,
      onProgress: params.onProgress,
    });

    updateTestRunChannel.run("completed", toDBBoolean(precheckPassed), runChannelId);

    persistChannelMetrics({
      test_run_id: params.test_run_id,
      channel: params.channel,
      metrics: calculateMetrics(formalExecution.formal_results),
      config: params.config,
    });

    return {
      channel_id: params.channel.id,
      channel_name: params.channel.name,
      precheck_passed: precheckPassed,
      precheck_total: precheckPlan.length,
      formal_total: formalPlan.length,
      formal_completed: formalExecution.completed,
    };
  } catch (error) {
    updateTestRunChannel.run("failed", toDBBoolean(precheckPassed), runChannelId);
    throw error;
  }
}

export async function runTestSuite(
  channels: Channel[],
  cases: TestCase[],
  assembly: Assembly,
  config: TestConfig,
  onProgress?: ProgressCallback,
): Promise<RunTestSuiteResult> {
  validateConfig(config);

  if (channels.length === 0) {
    throw new Error("runTestSuite requires at least one channel");
  }
  if (cases.length === 0) {
    throw new Error("runTestSuite requires at least one test case");
  }

  const testRunId = randomUUID();
  insertTestRun.run(
    testRunId,
    `run-${new Date().toISOString()}`,
    "running",
    buildConfigSnapshot(channels, cases, assembly, config),
  );

  try {
    const channelSummaries = await Promise.all(
      channels.map((channel) =>
        runChannelSuite({
          test_run_id: testRunId,
          channel,
          cases,
          assembly,
          config,
          onProgress,
        }),
      ),
    );

    updateTestRunStatus.run("completed", new Date().toISOString(), testRunId);
    return {
      test_run_id: testRunId,
      status: "completed",
      channel_summaries: channelSummaries,
    };
  } catch (error) {
    updateTestRunStatus.run("failed", new Date().toISOString(), testRunId);
    throw error;
  }
}
