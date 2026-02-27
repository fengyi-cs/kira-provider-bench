import {
  listChannels,
  getChannel,
  createChannel,
  updateChannel,
  deleteChannel,
  type CreateChannelInput,
  type UpdateChannelInput,
} from "./channels.ts";
import {
  discoverModels,
  type DiscoverModelsInput,
} from "./model-discovery.ts";
import {
  createTemplateFromJson,
  deleteTemplate,
  importAssembliesFromPath,
  listAssemblies,
  getAssembly,
  type UploadTemplateInput,
} from "./assemblies.ts";
import {
  createCase,
  importCasesFromJSONL,
  listCases,
  type CreateCaseInput,
  type CaseFilters,
} from "./cases.ts";
import {
  getDefaultConfig,
  validateConfig,
  type TestConfig,
} from "./test-config.ts";
import {
  runTestSuite,
  type ProgressEvent,
} from "./engine/orchestrator.ts";
import {
  getTestRun,
  listTestRuns,
  listTestRunChannels,
  listTestRunMetricsByRun,
} from "./db/queries.ts";
import { db } from "./db/index.ts";
import { getChannelTrends, getComparativeView } from "./trends.ts";
import { generateReport } from "./report.ts";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function errorResponse(error: string, code: number): Response {
  return new Response(JSON.stringify({ error, code }), {
    status: code,
    headers: { "Content-Type": "application/json" },
  });
}

function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

async function readJsonBody<T = unknown>(req: Request): Promise<T> {
  const text = await req.text();
  if (!text.trim()) throw new Error("Request body is empty");
  return JSON.parse(text) as T;
}

function extractPathParam(pathname: string, prefix: string): string | null {
  if (!pathname.startsWith(prefix)) return null;
  const rest = pathname.slice(prefix.length);
  const slash = rest.indexOf("/");
  return slash === -1 ? rest : rest.substring(0, slash);
}

type ProgressListener = (event: ProgressEvent) => void;

interface ActiveRun {
  listeners: Set<ProgressListener>;
  finished: boolean;
  finalStatus: "completed" | "failed" | null;
  events: ProgressEvent[];
}

const activeRuns = new Map<string, ActiveRun>();

function getOrCreateActiveRun(runId: string): ActiveRun {
  let run = activeRuns.get(runId);
  if (!run) {
    run = { listeners: new Set(), finished: false, finalStatus: null, events: [] };
    activeRuns.set(runId, run);
  }
  return run;
}

function emitToListeners(runId: string, event: ProgressEvent): void {
  const run = activeRuns.get(runId);
  if (!run) return;
  run.events.push(event);
  for (const listener of run.listeners) {
    try { listener(event); } catch { /* disconnected */ }
  }
}

function markRunFinished(runId: string, status: "completed" | "failed"): void {
  const run = activeRuns.get(runId);
  if (!run) return;
  run.finished = true;
  run.finalStatus = status;
  setTimeout(() => activeRuns.delete(runId), 30_000);
}

import { SPA_INDEX_HTML, STATIC_ASSETS } from "./ui/inline.ts";

export async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const { pathname } = url;
  const method = req.method;

  try {
    if (pathname.startsWith("/api/")) {
      if (method === "GET" && pathname === "/api/health") {
        return jsonResponse({ status: "ok" });
      }

      if (pathname === "/api/channels" && method === "GET") {
        return jsonResponse(listChannels());
      }
      if (pathname === "/api/channels" && method === "POST") {
        const body = await readJsonBody<CreateChannelInput>(req);
        return jsonResponse(createChannel(body), 201);
      }
      if (pathname === "/api/channels/discover-models" && method === "POST") {
        const body = await readJsonBody<DiscoverModelsInput>(req);
        const baseUrl = body.base_url?.trim();
        const apiKey = body.api_key?.trim();

        if (!baseUrl) return errorResponse("base_url is required", 400);
        if (!apiKey) return errorResponse("api_key is required", 400);

        const result = await discoverModels({
          base_url: baseUrl,
          api_key: apiKey,
          provider_name: body.provider_name,
        });
        return jsonResponse(result);
      }
      if (pathname.startsWith("/api/channels/") && method === "GET") {
        const id = extractPathParam(pathname, "/api/channels/");
        if (!id) return errorResponse("Missing channel id", 400);
        const channel = getChannel(id);
        if (!channel) return errorResponse("Channel not found", 404);
        return jsonResponse(channel);
      }
      if (pathname.startsWith("/api/channels/") && method === "PUT") {
        const id = extractPathParam(pathname, "/api/channels/");
        if (!id) return errorResponse("Missing channel id", 400);
        const body = await readJsonBody<UpdateChannelInput>(req);
        return jsonResponse(updateChannel(id, body));
      }
      if (pathname.startsWith("/api/channels/") && method === "DELETE") {
        const id = extractPathParam(pathname, "/api/channels/");
        if (!id) return errorResponse("Missing channel id", 400);
        deleteChannel(id);
        return jsonResponse({ success: true });
      }

      if (pathname === "/api/assemblies" && method === "GET") {
        return jsonResponse(listAssemblies());
      }
      if (pathname === "/api/assemblies/import" && method === "POST") {
        const body = await readJsonBody<{ path: string }>(req);
        if (!body.path) return errorResponse("path is required", 400);
        return jsonResponse(importAssembliesFromPath(body.path), 201);
      }
      if (pathname === "/api/assemblies/upload" && method === "POST") {
        const body = await readJsonBody<UploadTemplateInput>(req);
        return jsonResponse(createTemplateFromJson(body), 201);
      }
      if (pathname.startsWith("/api/assemblies/") && pathname !== "/api/assemblies/import" && method === "GET") {
        const id = extractPathParam(pathname, "/api/assemblies/");
        if (!id) return errorResponse("Missing assembly id", 400);
        const assembly = getAssembly(id);
        if (!assembly) return errorResponse("Assembly not found", 404);
        return jsonResponse(assembly);
      }
      if (
        pathname.startsWith("/api/assemblies/")
        && pathname !== "/api/assemblies/import"
        && pathname !== "/api/assemblies/upload"
        && method === "DELETE"
      ) {
        const id = extractPathParam(pathname, "/api/assemblies/");
        if (!id) return errorResponse("Missing assembly id", 400);
        return jsonResponse(deleteTemplate(id));
      }

      if (pathname === "/api/cases" && method === "GET") {
        const filters: CaseFilters = {};
        const suite = url.searchParams.get("suite");
        const assemblyId = url.searchParams.get("assembly_id");
        if (suite) filters.suite = suite;
        if (assemblyId) filters.assembly_id = assemblyId;
        return jsonResponse(listCases(filters));
      }
      if (pathname === "/api/cases" && method === "POST") {
        const body = await readJsonBody<CreateCaseInput>(req);
        return jsonResponse(createCase(body), 201);
      }
      if (pathname === "/api/cases/import" && method === "POST") {
        const body = await readJsonBody<{ path: string; assembly_id?: string }>(req);
        if (!body.path) return errorResponse("path is required", 400);
        return jsonResponse(importCasesFromJSONL(body.path, body.assembly_id), 201);
      }

      if (pathname === "/api/test-runs" && method === "POST") {
        return await handleCreateTestRun(req);
      }
      if (pathname === "/api/test-runs" && method === "GET") {
        return jsonResponse(listTestRuns.all());
      }

      if (/^\/api\/test-runs\/[^/]+$/.test(pathname) && method === "GET") {
        const id = extractPathParam(pathname, "/api/test-runs/");
        if (!id) return errorResponse("Missing test run id", 400);
        return handleGetTestRunDetail(id);
      }

      if (/^\/api\/test-runs\/[^/]+\/progress$/.test(pathname) && method === "GET") {
        const id = pathname.replace("/api/test-runs/", "").replace("/progress", "");
        return handleTestRunProgress(id);
      }

      if (/^\/api\/test-runs\/[^/]+\/report$/.test(pathname) && method === "GET") {
        const id = pathname.replace("/api/test-runs/", "").replace("/report", "");
        return await handleTestRunReport(id);
      }

      if (pathname === "/api/trends" && method === "GET") {
        return handleTrendsQuery(url);
      }

      return errorResponse("Not Found", 404);
    }

    if (method === "GET" && pathname.startsWith("/assets/")) {
      const asset = STATIC_ASSETS[pathname];
      if (!asset) return errorResponse("Not Found", 404);
      return new Response(asset.content, {
        headers: {
          "Content-Type": asset.contentType,
          "Cache-Control": asset.cacheControl,
        },
      });
    }

    if (method === "GET") {
      return htmlResponse(SPA_INDEX_HTML);
    }

    return errorResponse("Not Found", 404);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("not found")) return errorResponse(message, 404);
    if (message.includes("required") || message.includes("Invalid") || message.includes("Missing") || message.includes("cannot be empty")) {
      return errorResponse(message, 400);
    }
    return errorResponse(message, 500);
  }
}

interface CreateTestRunBody {
  channel_ids: string[];
  case_ids: string[];
  assembly_id: string;
  config?: Partial<TestConfig>;
}

async function handleCreateTestRun(req: Request): Promise<Response> {
  const body = await readJsonBody<CreateTestRunBody>(req);

  if (!body.channel_ids?.length) {
    return errorResponse("channel_ids must be a non-empty array", 400);
  }
  if (!body.case_ids?.length) {
    return errorResponse("case_ids must be a non-empty array", 400);
  }
  if (!body.assembly_id) {
    return errorResponse("assembly_id is required", 400);
  }

  const channels = body.channel_ids.map((id) => {
    const ch = getChannel(id);
    if (!ch) throw new Error(`Channel '${id}' not found`);
    return ch;
  });

  const assembly = getAssembly(body.assembly_id);
  if (!assembly) return errorResponse("Assembly not found", 404);

  const allCases = listCases({ assembly_id: body.assembly_id });
  const requestedIds = new Set(body.case_ids);
  const cases = allCases.filter((c) => requestedIds.has(c.case_id));
  if (cases.length === 0) {
    return errorResponse("No matching test cases found for the provided case_ids", 400);
  }

  const testConfig: TestConfig = { ...getDefaultConfig(), ...body.config };
  validateConfig(testConfig);

  const testRunId = await startTestRunAsync(channels, cases, assembly, testConfig);
  return jsonResponse({ test_run_id: testRunId, status: "running" }, 201);
}

/**
 * Starts the test suite asynchronously and returns the run ID immediately.
 * The orchestrator's insertTestRun is synchronous (bun:sqlite), so we detect
 * the new row via a before/after diff on listTestRuns after yielding one microtask.
 */
async function startTestRunAsync(
  channels: Parameters<typeof runTestSuite>[0],
  cases: Parameters<typeof runTestSuite>[1],
  assembly: Parameters<typeof runTestSuite>[2],
  config: Parameters<typeof runTestSuite>[3],
): Promise<string> {
  let resolveId: (id: string) => void;
  const idPromise = new Promise<string>((resolve) => { resolveId = resolve; });

  const beforeIds = new Set(
    (listTestRuns.all() as { id: string }[]).map((r) => r.id),
  );

  const runPromise = runTestSuite(channels, cases, assembly, config, (event) => {
    idPromise.then((runId) => emitToListeners(runId, event));
  });

  await new Promise((resolve) => setTimeout(resolve, 0));

  const newRun = (listTestRuns.all() as { id: string }[]).find(
    (r) => !beforeIds.has(r.id),
  );

  if (!newRun) {
    const result = await runPromise;
    return result.test_run_id;
  }

  const runId = newRun.id;
  resolveId!(runId);
  getOrCreateActiveRun(runId);

  runPromise
    .then((result) => markRunFinished(runId, result.status))
    .catch(() => markRunFinished(runId, "failed"));

  return runId;
}

function handleGetTestRunDetail(id: string): Response {
  const run = getTestRun.get(id) as Record<string, unknown> | undefined;
  if (!run) return errorResponse("Test run not found", 404);

  return jsonResponse({
    ...run,
    channels: listTestRunChannels.all(id),
    metrics: listTestRunMetricsByRun.all(id),
  });
}

function handleTestRunProgress(runId: string): Response {
  const run = getTestRun.get(runId) as { id: string; status: string } | undefined;
  if (!run) return errorResponse("Test run not found", 404);

  if (run.status === "completed" || run.status === "failed") {
    const encoder = new TextEncoder();
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done", status: run.status })}\n\n`));
        controller.close();
      },
    });
    return new Response(body, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      },
    });
  }

  const encoder = new TextEncoder();
  const activeRun = getOrCreateActiveRun(runId);

  const body = new ReadableStream({
    start(controller) {
      for (const event of activeRun.events) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", ...event })}\n\n`));
      }

      if (activeRun.finished) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done", status: activeRun.finalStatus })}\n\n`));
        controller.close();
        return;
      }

      let alive = true;

      const listener: ProgressListener = (event) => {
        if (!alive) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", ...event })}\n\n`));
        } catch {
          cleanup();
        }
      };

      activeRun.listeners.add(listener);

      const keepalive = setInterval(() => {
        if (!alive) return;
        try {
          controller.enqueue(encoder.encode(":keepalive\n\n"));
        } catch {
          cleanup();
        }
      }, 15_000);

      const checkDone = setInterval(() => {
        if (activeRun.finished) {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done", status: activeRun.finalStatus })}\n\n`));
          } catch { /* closed */ }
          cleanup();
        }
      }, 500);

      function cleanup() {
        if (!alive) return;
        alive = false;
        activeRun.listeners.delete(listener);
        clearInterval(keepalive);
        clearInterval(checkDone);
        try { controller.close(); } catch { /* already closed */ }
      }
    },
    cancel() {
      // Browser disconnected — cleanup handled by the alive flag
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    },
  });
}

async function handleTestRunReport(runId: string): Promise<Response> {
  const run = getTestRun.get(runId) as { id: string; status: string } | undefined;
  if (!run) return errorResponse("Test run not found", 404);

  if (run.status !== "completed") {
    return jsonResponse({ status: run.status });
  }

  try {
    const report = await generateReport(runId);
    return jsonResponse({ status: run.status, report });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return errorResponse(message, 500);
  }
}

function handleTrendsQuery(url: URL): Response {
  const channelId = url.searchParams.get("channel_id");
  const channelIdsParam = url.searchParams.get("channel_ids");
  const limit = Math.min(Math.max(1, Number(url.searchParams.get("limit") ?? "20")), 100);

  // 多渠道对比模式
  if (channelIdsParam) {
    const channelIds = channelIdsParam.split(",").map(id => id.trim()).filter(Boolean);
    const data = getComparativeView(channelIds, limit);
    return jsonResponse(data);
  }

  // 单渠道趋势模式
  if (channelId) {
    const data = getChannelTrends(channelId, limit);
    return jsonResponse(data);
  }

  // 无过滤参数：返回所有渠道的最新指标
  const query = `
    SELECT m.*, r.name as run_name, r.status as run_status, r.created_at as run_created_at
    FROM test_run_metrics m
    JOIN test_runs r ON r.id = m.test_run_id
    ORDER BY r.created_at DESC
    LIMIT ?
  `;
  const rows = db.prepare(query).all(limit);
  return jsonResponse(rows);
}
