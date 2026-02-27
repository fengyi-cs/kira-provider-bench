import type { Channel } from "../channels.ts";

export interface ChatMessage {
  role: string;
  content: string;
}

export interface RequestTimeouts {
  ttfb_ms: number;
  idle_ms: number;
  total_ms: number;
}

export interface SendChatRequestConfig {
  temperature?: number;
  timeouts?: Partial<RequestTimeouts>;
  signal?: AbortSignal;
}

export type TimeoutType = "none" | "ttfb" | "idle" | "total";

export interface StreamConsumeResult {
  text: string;
  finish_reason?: string;
  response_time_ms: number;
  timed_out: boolean;
  timeout_type: TimeoutType;
}

export interface SendChatRequestResult extends StreamConsumeResult {
  provider: "openai" | "google";
  fallback_used: boolean;
}

type GooglePayload = {
  contents: Array<{ role: string; parts: Array<{ text: string }> }>;
  generationConfig: { temperature: number };
  systemInstruction?: { parts: Array<{ text: string }> };
};

const DEFAULT_TIMEOUTS: RequestTimeouts = {
  ttfb_ms: 60_000,
  idle_ms: 10_000,
  total_ms: 180_000,
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeGoogleLikeBaseURL(baseURL: string): string {
  return baseURL.replace(/\/(v1|v1beta|v1alpha)\/?$/i, "");
}

function isFormatMismatchError(status: number, errorBody: string): boolean {
  if (status !== 503) return false;
  if (errorBody.includes("format_type_mismatch")) return true;

  try {
    const parsed = JSON.parse(errorBody) as Record<string, unknown>;
    const error = parsed.error;
    if (!isPlainObject(error)) return false;

    const details = error.details;
    if (!isPlainObject(details)) return false;

    const filteredProviders = details.filteredProviders;
    if (!Array.isArray(filteredProviders)) return false;

    return filteredProviders.some((item) => {
      return isPlainObject(item) && item.reason === "format_type_mismatch";
    });
  } catch {
    return false;
  }
}

function resolveTimeouts(input?: Partial<RequestTimeouts>): RequestTimeouts {
  return {
    ttfb_ms: input?.ttfb_ms ?? DEFAULT_TIMEOUTS.ttfb_ms,
    idle_ms: input?.idle_ms ?? DEFAULT_TIMEOUTS.idle_ms,
    total_ms: input?.total_ms ?? DEFAULT_TIMEOUTS.total_ms,
  };
}

function createLinkedAbortController(signal?: AbortSignal): {
  controller: AbortController;
  cleanup: () => void;
} {
  const controller = new AbortController();

  if (!signal) {
    return { controller, cleanup: () => {} };
  }

  if (signal.aborted) {
    controller.abort();
    return { controller, cleanup: () => {} };
  }

  const onAbort = () => controller.abort();
  signal.addEventListener("abort", onAbort, { once: true });
  return {
    controller,
    cleanup: () => signal.removeEventListener("abort", onAbort),
  };
}

function extractChunkTextAndFinishReason(chunk: Record<string, unknown>): {
  textDelta: string;
  finishReason?: string;
} {
  let textDelta = "";
  let finishReason: string | undefined;

  const choices = chunk.choices;
  if (Array.isArray(choices) && choices.length > 0) {
    const firstChoice = choices[0];
    if (isPlainObject(firstChoice)) {
      const delta = firstChoice.delta;
      if (isPlainObject(delta) && typeof delta.content === "string") {
        textDelta += delta.content;
      }

      if (typeof firstChoice.finish_reason === "string") {
        finishReason = firstChoice.finish_reason;
      }
    }
  }

  const candidates = chunk.candidates;
  if (Array.isArray(candidates) && candidates.length > 0) {
    const firstCandidate = candidates[0];
    if (isPlainObject(firstCandidate)) {
      const content = firstCandidate.content;
      if (isPlainObject(content) && Array.isArray(content.parts)) {
        const fragments: string[] = [];
        for (const part of content.parts) {
          if (isPlainObject(part) && typeof part.text === "string") {
            fragments.push(part.text);
          }
        }
        if (fragments.length > 0) {
          textDelta += fragments.join("");
        }
      }

      if (typeof firstCandidate.finishReason === "string") {
        finishReason = firstCandidate.finishReason;
      } else if (typeof firstCandidate.finish_reason === "string") {
        finishReason = firstCandidate.finish_reason;
      }
    }
  }

  return { textDelta, finishReason };
}

export async function consumeSSEStream(
  response: Response,
  timeouts?: Partial<RequestTimeouts>,
): Promise<StreamConsumeResult> {
  if (!response.body) {
    throw new Error("Response body is null");
  }

  const resolvedTimeouts = resolveTimeouts(timeouts);

  const startedAt = Date.now();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let text = "";
  let finishReason: string | undefined;
  let firstTokenReceived = false;
  let timeoutType: TimeoutType = "none";

  try {
    while (true) {
      const elapsed = Date.now() - startedAt;
      if (elapsed > resolvedTimeouts.total_ms) {
        timeoutType = "total";
        break;
      }

      const maxWait = firstTokenReceived ? resolvedTimeouts.idle_ms : resolvedTimeouts.ttfb_ms;

      const chunkOrTimeout = await Promise.race([
        reader.read(),
        new Promise<"timeout">((resolve) => {
          setTimeout(() => resolve("timeout"), maxWait);
        }),
      ]);

      if (chunkOrTimeout === "timeout") {
        timeoutType = firstTokenReceived ? "idle" : "ttfb";
        break;
      }

      if (chunkOrTimeout.done) {
        break;
      }

      if (!firstTokenReceived) {
        firstTokenReceived = true;
      }

      buffer += decoder.decode(chunkOrTimeout.value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(":")) continue;
        if (trimmed === "data: [DONE]") continue;
        if (!trimmed.startsWith("data:")) continue;

        const jsonText = trimmed.slice(5).trimStart();
        try {
          const parsed = JSON.parse(jsonText) as Record<string, unknown>;
          const extracted = extractChunkTextAndFinishReason(parsed);
          if (extracted.textDelta.length > 0) {
            text += extracted.textDelta;
          }
          if (extracted.finishReason) {
            finishReason = extracted.finishReason;
          }
        } catch {
        }
      }
    }
  } finally {
    if (timeoutType !== "none") {
      await reader.cancel().catch(() => {});
    }
    reader.releaseLock();
  }

  const responseTimeMs = Date.now() - startedAt;
  if (timeoutType === "none") {
    return {
      text,
      finish_reason: finishReason,
      response_time_ms: responseTimeMs,
      timed_out: false,
      timeout_type: "none",
    };
  }

  return {
    text,
    finish_reason: finishReason,
    response_time_ms: responseTimeMs,
    timed_out: true,
    timeout_type: timeoutType,
  };
}

export function convertToGooglePayload(messages: ChatMessage[]): GooglePayload {
  const systemTexts: string[] = [];
  const contents: GooglePayload["contents"] = [];

  for (const message of messages) {
    if (!message.content) continue;

    if (message.role === "system") {
      systemTexts.push(message.content);
      continue;
    }

    const mappedRole = message.role === "assistant" ? "model" : "user";
    contents.push({ role: mappedRole, parts: [{ text: message.content }] });
  }

  if (contents.length === 0) {
    contents.push({ role: "user", parts: [{ text: "Continue." }] });
  }

  const payload: GooglePayload = {
    contents,
    generationConfig: {
      temperature: 0.7,
    },
  };

  if (systemTexts.length > 0) {
    payload.systemInstruction = {
      parts: [{ text: systemTexts.join("\n\n") }],
    };
  }

  return payload;
}

async function postStreamRequest(params: {
  url: string;
  headers: Record<string, string>;
  body: string;
  signal?: AbortSignal;
  timeouts: RequestTimeouts;
}): Promise<{ response?: Response; timedOut: boolean }> {
  const { controller, cleanup } = createLinkedAbortController(params.signal);
  let totalTimedOut = false;
  const timer = setTimeout(() => {
    totalTimedOut = true;
    controller.abort();
  }, params.timeouts.total_ms);

  try {
    const response = await fetch(params.url, {
      method: "POST",
      headers: params.headers,
      body: params.body,
      signal: controller.signal,
    });
    return { response, timedOut: false };
  } catch (error) {
    if (totalTimedOut) {
      return { timedOut: true };
    }
    throw error;
  } finally {
    clearTimeout(timer);
    cleanup();
  }
}

export async function sendChatRequest(
  channel: Pick<Channel, "base_url" | "api_key" | "model">,
  messages: ChatMessage[],
  config: SendChatRequestConfig,
): Promise<SendChatRequestResult> {
  const timeouts = resolveTimeouts(config.timeouts);
  const temperature = config.temperature ?? 0.7;
  const baseURL = normalizeGoogleLikeBaseURL(channel.base_url);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${channel.api_key}`,
  };

  const openaiURL = `${baseURL}/v1/chat/completions`;
  const openaiBody = JSON.stringify({
    model: channel.model,
    messages: messages.map((item) => ({ role: item.role, content: item.content })),
    stream: true,
    temperature,
  });

  const openaiStart = Date.now();
  const openaiResp = await postStreamRequest({
    url: openaiURL,
    headers,
    body: openaiBody,
    signal: config.signal,
    timeouts,
  });

  if (openaiResp.timedOut) {
    return {
      text: "",
      finish_reason: undefined,
      response_time_ms: Date.now() - openaiStart,
      timed_out: true,
      timeout_type: "total",
      provider: "openai",
      fallback_used: false,
    };
  }

  if (!openaiResp.response) {
    throw new Error("OpenAI request failed before receiving a response");
  }

  if (openaiResp.response.ok) {
    const streamed = await consumeSSEStream(openaiResp.response, timeouts);
    return {
      ...streamed,
      provider: "openai",
      fallback_used: false,
    };
  }

  const errorBody = await openaiResp.response.text().catch(() => "");
  if (!isFormatMismatchError(openaiResp.response.status, errorBody)) {
    throw new Error(`OpenAI HTTP ${openaiResp.response.status}: ${errorBody.slice(0, 500)}`);
  }

  const googleURL = `${baseURL}/v1beta/models/${encodeURIComponent(channel.model)}:streamGenerateContent?alt=sse`;
  const googlePayload = convertToGooglePayload(messages);
  googlePayload.generationConfig.temperature = temperature;

  const googleStart = Date.now();
  const googleResp = await postStreamRequest({
    url: googleURL,
    headers,
    body: JSON.stringify(googlePayload),
    signal: config.signal,
    timeouts,
  });

  if (googleResp.timedOut) {
    return {
      text: "",
      finish_reason: undefined,
      response_time_ms: Date.now() - googleStart,
      timed_out: true,
      timeout_type: "total",
      provider: "google",
      fallback_used: true,
    };
  }

  if (!googleResp.response) {
    throw new Error("Google fallback request failed before receiving a response");
  }

  if (!googleResp.response.ok) {
    const googleErrorBody = await googleResp.response.text().catch(() => "");
    throw new Error(`Google fallback HTTP ${googleResp.response.status}: ${googleErrorBody.slice(0, 500)}`);
  }

  const streamed = await consumeSSEStream(googleResp.response, timeouts);
  return {
    ...streamed,
    provider: "google",
    fallback_used: true,
  };
}
