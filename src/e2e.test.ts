import { randomUUID } from "node:crypto";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { db } from "./db/index.ts";
import { handleRequest } from "./router.ts";

let appServer: ReturnType<typeof Bun.serve> | null = null;
let providerServer: ReturnType<typeof Bun.serve> | null = null;
let providerRequestCount = 0;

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForProgressDone(
  baseUrl: string,
  runId: string,
  timeoutMs: number,
): Promise<"completed" | "failed"> {
  const res = await fetch(`${baseUrl}/api/test-runs/${runId}/progress`, {
    headers: { Accept: "text/event-stream" },
    signal: AbortSignal.timeout(timeoutMs),
  });

  expect(res.status).toBe(200);
  if (!res.body) throw new Error("SSE response body is missing");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;

      buffer += decoder.decode(chunk.value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;

        const payloadText = trimmed.slice(5).trim();
        if (!payloadText) continue;

        let payload: { type?: string; status?: unknown };
        try {
          payload = JSON.parse(payloadText) as { type?: string; status?: unknown };
        } catch {
          continue;
        }

        if (payload.type === "done") {
          const status = String(payload.status);
          if (status === "completed" || status === "failed") {
            return status;
          }
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }

  throw new Error("SSE finished without a done event");
}

async function waitForRunCompletion(
  baseUrl: string,
  runId: string,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  const deadline = Date.now() + timeoutMs;
  let lastStatus = "unknown";

  while (Date.now() < deadline) {
    const res = await fetch(`${baseUrl}/api/test-runs/${runId}`);
    expect(res.status).toBe(200);

    const detail = (await res.json()) as Record<string, unknown>;
    lastStatus = String(detail.status ?? "unknown");

    if (lastStatus === "completed" || lastStatus === "failed") {
      return detail;
    }

    await sleep(80);
  }

  throw new Error(`Timed out waiting test run completion (last status: ${lastStatus})`);
}

function clearAIEnhancerEnv(): {
  baseUrl: string | undefined;
  apiKey: string | undefined;
  model: string | undefined;
} {
  const saved = {
    baseUrl: process.env.AI_ENHANCER_BASE_URL,
    apiKey: process.env.AI_ENHANCER_API_KEY,
    model: process.env.AI_ENHANCER_MODEL,
  };

  delete process.env.AI_ENHANCER_BASE_URL;
  delete process.env.AI_ENHANCER_API_KEY;
  delete process.env.AI_ENHANCER_MODEL;

  return saved;
}

function restoreAIEnhancerEnv(saved: {
  baseUrl: string | undefined;
  apiKey: string | undefined;
  model: string | undefined;
}): void {
  if (saved.baseUrl !== undefined) process.env.AI_ENHANCER_BASE_URL = saved.baseUrl;
  if (saved.apiKey !== undefined) process.env.AI_ENHANCER_API_KEY = saved.apiKey;
  if (saved.model !== undefined) process.env.AI_ENHANCER_MODEL = saved.model;
}

describe("e2e API workflow", () => {
  beforeAll(() => {
    providerServer = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(req) {
        const { pathname } = new URL(req.url);

        if (req.method === "POST" && pathname === "/v1/chat/completions") {
          providerRequestCount += 1;

          const ssePayload =
            `data: ${JSON.stringify({ choices: [{ delta: { content: `mock-response-${providerRequestCount}` }, finish_reason: null }] })}\n\n` +
            `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n` +
            "data: [DONE]\n\n";

          return new Response(ssePayload, {
            status: 200,
            headers: {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache",
              Connection: "keep-alive",
            },
          });
        }

        return new Response("Not Found", { status: 404 });
      },
    });

    appServer = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: handleRequest,
    });
  });

  afterAll(() => {
    appServer?.stop(true);
    providerServer?.stop(true);
  });

  beforeEach(() => {
    providerRequestCount = 0;
    resetBenchTables();
  });

  test("covers health -> channel -> assembly/cases import -> run -> report -> trends", async () => {
    if (!appServer || !providerServer) {
      throw new Error("Servers are not initialized");
    }

    const appBaseUrl = appServer.url.origin;
    const providerBaseUrl = providerServer.url.origin;

    const fixtureRoot = await mkdtemp(join(tmpdir(), "kpb-e2e-"));
    const assemblyDir = join(fixtureRoot, "kpb-e2e@1.0.0");
    const nestedAssemblyDir = join(fixtureRoot, "nested", "models");
    const caseId = `case-${randomUUID()}`;

    await mkdir(assemblyDir, { recursive: true });
    await mkdir(nestedAssemblyDir, { recursive: true });
    await writeFile(
      join(assemblyDir, "platform.json"),
      JSON.stringify({
        model: "gemini-3.0-pro",
        model_version: "1.8.0",
        header_template: [{ role: "system", content: [{ type: "text", text: "You are test assistant." }] }],
        footer_template: [],
        user_content_template: "Input={{user_input}} Topic={{topic}}",
      }),
      "utf-8",
    );
    await writeFile(
      join(nestedAssemblyDir, "backup-template.json"),
      JSON.stringify({
        model: "gemini-2.5-pro",
        model_version: "2.5.0",
        header_template: [{ role: "system", content: [{ type: "text", text: "Backup template." }] }],
        footer_template: [],
        user_content_template: "Backup {{user_input}}",
      }),
      "utf-8",
    );

    const casesFilePath = join(fixtureRoot, "cases.jsonl");
    await writeFile(
      casesFilePath,
      `${JSON.stringify({
        case_id: caseId,
        suite: "e2e",
        vars: { topic: "workflow" },
        userInput: "hello-from-e2e",
      })}\n`,
      "utf-8",
    );

    try {
      const healthRes = await fetch(`${appBaseUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toEqual({ status: "ok" });

      const createChannelRes = await fetch(`${appBaseUrl}/api/channels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "e2e-channel",
          provider_name: "openai-compatible",
          base_url: providerBaseUrl,
          api_key: "sk-e2e",
          model: "mock-model",
        }),
      });
      expect(createChannelRes.status).toBe(201);
      const createdChannel = (await createChannelRes.json()) as {
        id: string;
        base_url: string;
      };
      expect(typeof createdChannel.id).toBe("string");
      expect(createdChannel.base_url).toBe(providerBaseUrl);

      const listChannelsRes = await fetch(`${appBaseUrl}/api/channels`);
      expect(listChannelsRes.status).toBe(200);
      const channels = (await listChannelsRes.json()) as Array<{ id: string }>;
      expect(channels.some((item) => item.id === createdChannel.id)).toBe(true);

      const importAssemblyRes = await fetch(`${appBaseUrl}/api/assemblies/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: fixtureRoot }),
      });
      expect(importAssemblyRes.status).toBe(201);
      const importedAssemblyResult = (await importAssemblyRes.json()) as {
        imported: number;
        skipped: number;
        total: number;
        assemblies: Array<{ id: string; name: string }>;
      };
      expect(importedAssemblyResult.imported).toBe(2);
      expect(importedAssemblyResult.skipped).toBe(0);
      expect(importedAssemblyResult.total).toBe(2);

      const importedAssembly = importedAssemblyResult.assemblies.find(
        (item) => item.name === "gemini-3.0-pro"
      );
      expect(importedAssembly).toBeDefined();
      if (!importedAssembly) {
        throw new Error("Expected gemini-3.0-pro assembly to be imported");
      }

      const createCaseRes = await fetch(`${appBaseUrl}/api/cases`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assembly_id: importedAssembly.id,
          suite: "manual",
          vars: { topic: "manual-topic" },
          user_input: "manual-input",
        }),
      });
      expect(createCaseRes.status).toBe(201);
      const createdCase = (await createCaseRes.json()) as { case_id: string; suite: string };
      expect(createdCase.suite).toBe("manual");
      expect(typeof createdCase.case_id).toBe("string");

      const importCasesRes = await fetch(`${appBaseUrl}/api/cases/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: casesFilePath, assembly_id: importedAssembly.id }),
      });
      expect(importCasesRes.status).toBe(201);
      const importCasesResult = (await importCasesRes.json()) as {
        imported: number;
        skipped: number;
      };
      expect(importCasesResult.imported).toBe(1);
      expect(importCasesResult.skipped).toBe(0);

      const listCasesRes = await fetch(
        `${appBaseUrl}/api/cases?assembly_id=${encodeURIComponent(importedAssembly.id)}`
      );
      expect(listCasesRes.status).toBe(200);
      const importedCases = (await listCasesRes.json()) as Array<{ case_id: string }>;
      expect(importedCases.some((item) => item.case_id === caseId)).toBe(true);
      expect(importedCases.length).toBe(2);

      const createRunRes = await fetch(`${appBaseUrl}/api/test-runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel_ids: [createdChannel.id],
          case_ids: [caseId],
          assembly_id: importedAssembly.id,
          config: {
            precheckCount: 1,
            testCount: 2,
            skipOnPrecheckFail: false,
            requestTimeout: 5,
            concurrentRequests: 1,
            retryOnFailure: false,
            retryCount: 0,
          },
        }),
      });
      expect(createRunRes.status).toBe(201);
      const createRunResult = (await createRunRes.json()) as {
        test_run_id: string;
        status: string;
      };
      expect(createRunResult.status).toBe("running");
      expect(typeof createRunResult.test_run_id).toBe("string");

      const runId = createRunResult.test_run_id;
      const doneStatus = await waitForProgressDone(appBaseUrl, runId, 20_000);
      expect(doneStatus).toBe("completed");

      const runDetail = await waitForRunCompletion(appBaseUrl, runId, 20_000);
      expect(runDetail.id).toBe(runId);
      expect(runDetail.status).toBe("completed");

      const runConfig = JSON.parse(String(runDetail.config_json)) as {
        config: { precheckCount: number; testCount: number };
      };
      expect(runConfig.config.precheckCount).toBe(1);
      expect(runConfig.config.testCount).toBe(2);

      const channelsInRun = runDetail.channels as Array<{ channel_id: string }>;
      expect(Array.isArray(channelsInRun)).toBe(true);
      expect(channelsInRun).toHaveLength(1);
      expect(channelsInRun[0]?.channel_id).toBe(createdChannel.id);

      const metrics = runDetail.metrics as Array<{
        channel_id: string;
        total_requests: number;
        successful_requests: number;
        connectivity_rate: number;
      }>;
      expect(Array.isArray(metrics)).toBe(true);
      expect(metrics).toHaveLength(1);
      expect(metrics[0]?.channel_id).toBe(createdChannel.id);
      expect(metrics[0]?.total_requests).toBe(2);
      expect(metrics[0]?.successful_requests).toBe(2);
      expect(metrics[0]!.connectivity_rate).toBeGreaterThan(0);

      expect(providerRequestCount).toBe(3);

      const savedAIEnv = clearAIEnhancerEnv();
      try {
        const reportRes = await fetch(`${appBaseUrl}/api/test-runs/${runId}/report`);
        expect(reportRes.status).toBe(200);

        const reportBody = (await reportRes.json()) as {
          status: string;
          report?: {
            overview: { test_run_id: string; total_formal_requests: number };
            channel_metrics_table: unknown[];
            channel_ranking: unknown[];
            recommendations: unknown[];
          };
        };

        expect(reportBody.status).toBe("completed");
        expect(reportBody.report).toBeDefined();
        expect(reportBody.report?.overview.test_run_id).toBe(runId);
        expect(reportBody.report?.overview.total_formal_requests).toBe(2);
        expect(Array.isArray(reportBody.report?.channel_metrics_table)).toBe(true);
        expect(Array.isArray(reportBody.report?.channel_ranking)).toBe(true);
        expect(Array.isArray(reportBody.report?.recommendations)).toBe(true);
      } finally {
        restoreAIEnhancerEnv(savedAIEnv);
      }

      const trendsRes = await fetch(
        `${appBaseUrl}/api/trends?channel_id=${encodeURIComponent(createdChannel.id)}&limit=10`,
      );
      expect(trendsRes.status).toBe(200);

      const trends = (await trendsRes.json()) as Array<{
        test_run_id: string;
        channel_id: string;
        run_name: string;
        total_requests: number;
        connectivity_rate: number;
      }>;

      expect(Array.isArray(trends)).toBe(true);
      expect(trends.length).toBeGreaterThan(0);
      expect(trends[0]?.test_run_id).toBe(runId);
      expect(trends[0]?.channel_id).toBe(createdChannel.id);
      expect(typeof trends[0]?.run_name).toBe("string");
      expect(typeof trends[0]?.total_requests).toBe("number");
      expect(typeof trends[0]?.connectivity_rate).toBe("number");

      const deleteChannelRes = await fetch(`${appBaseUrl}/api/channels/${createdChannel.id}`, {
        method: "DELETE",
      });
      expect(deleteChannelRes.status).toBe(200);
      const deleteChannelPayload = (await deleteChannelRes.json()) as { success: boolean };
      expect(deleteChannelPayload.success).toBe(true);

      const channelsAfterDeleteRes = await fetch(`${appBaseUrl}/api/channels`);
      expect(channelsAfterDeleteRes.status).toBe(200);
      const channelsAfterDelete = (await channelsAfterDeleteRes.json()) as Array<{ id: string }>;
      expect(channelsAfterDelete.some((item) => item.id === createdChannel.id)).toBe(false);
    } finally {
      await rm(fixtureRoot, { recursive: true, force: true });
    }
  });
});
