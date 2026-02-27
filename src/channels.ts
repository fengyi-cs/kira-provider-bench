import { randomUUID } from "node:crypto";
import {
  insertChannel,
  updateChannel as updateChannelStmt,
  getChannel as getChannelStmt,
  listChannels as listChannelsStmt,
} from "./db/queries.ts";
import { db } from "./db/index.ts";

/**
 * Normalize base_url by stripping /v1, /v1beta, /v1alpha suffixes
 * Compatible with Mira normalizeGoogleLikeBaseURL behavior
 */
function normalizeBaseURL(url: string): string {
  return url.replace(/\/(v1|v1beta|v1alpha)$/, "");
}

/**
 * Validate required fields are non-empty
 */
function validateChannelInput(data: {
  name?: string;
  provider_name?: string;
  base_url?: string;
  api_key?: string;
  model?: string;
}): void {
  const required = ["name", "provider_name", "base_url", "api_key", "model"];
  for (const field of required) {
    const value = data[field as keyof typeof data];
    if (value === undefined || value === null || value.trim() === "") {
      throw new Error(`Field '${field}' is required and cannot be empty`);
    }
  }
}

export interface Channel {
  id: string;
  name: string;
  provider_name: string;
  base_url: string;
  api_key: string;
  model: string;
  created_at: string;
  updated_at: string;
}

export interface CreateChannelInput {
  name: string;
  provider_name: string;
  base_url: string;
  api_key: string;
  model: string;
}

export interface UpdateChannelInput {
  name?: string;
  provider_name?: string;
  base_url?: string;
  api_key?: string;
  model?: string;
}

export function listChannels(): Channel[] {
  return listChannelsStmt.all() as Channel[];
}

export function getChannel(id: string): Channel | null {
  const result = getChannelStmt.get(id) as Channel | undefined;
  return result ?? null;
}

export function createChannel(input: CreateChannelInput): Channel {
  validateChannelInput(input);

  const id = randomUUID();
  const normalizedBaseURL = normalizeBaseURL(input.base_url);

  insertChannel.run(
    id,
    input.name,
    input.provider_name,
    normalizedBaseURL,
    input.api_key,
    input.model
  );

  const created = getChannel(id);
  if (!created) {
    throw new Error("Failed to create channel");
  }
  return created;
}

export function updateChannel(
  id: string,
  updates: UpdateChannelInput
): Channel {
  const existing = getChannel(id);
  if (!existing) {
    throw new Error(`Channel with id '${id}' not found`);
  }

  // Merge updates with existing values
  const merged = {
    name: updates.name ?? existing.name,
    provider_name: updates.provider_name ?? existing.provider_name,
    base_url: updates.base_url ?? existing.base_url,
    api_key: updates.api_key ?? existing.api_key,
    model: updates.model ?? existing.model,
  };

  validateChannelInput(merged);

  const normalizedBaseURL = normalizeBaseURL(merged.base_url);

  updateChannelStmt.run(
    merged.name,
    merged.provider_name,
    normalizedBaseURL,
    merged.api_key,
    merged.model,
    id
  );

  const updated = getChannel(id);
  if (!updated) {
    throw new Error("Failed to update channel");
  }
  return updated;
}

export function deleteChannel(id: string): void {
  const existing = getChannel(id);
  if (!existing) {
    throw new Error(`Channel with id '${id}' not found`);
  }

  try {
    db.exec("BEGIN IMMEDIATE TRANSACTION");
    db.prepare("DELETE FROM test_run_metrics WHERE channel_id = ?").run(id);
    db.prepare("DELETE FROM test_results WHERE channel_id = ?").run(id);
    db.prepare("DELETE FROM test_run_channels WHERE channel_id = ?").run(id);
    db.prepare("DELETE FROM channels WHERE id = ?").run(id);
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {}
    throw error;
  }
}
