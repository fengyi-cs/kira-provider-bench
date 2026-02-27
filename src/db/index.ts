import { Database } from "bun:sqlite";
import { join } from "node:path";
import { config } from "../config.ts";

const schemaSql = `CREATE TABLE IF NOT EXISTS channels (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  base_url      TEXT NOT NULL,
  api_key       TEXT NOT NULL,
  model         TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS assemblies (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  version       TEXT NOT NULL,
  platform_json TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS test_cases (
  id          TEXT PRIMARY KEY,
  case_id     TEXT NOT NULL,
  suite       TEXT NOT NULL,
  assembly_id TEXT NOT NULL REFERENCES assemblies(id),
  vars        TEXT NOT NULL DEFAULT '{}',
  user_input  TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS test_runs (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending',
  config_json  TEXT NOT NULL DEFAULT '{}',
  started_at   TEXT,
  completed_at TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS test_run_channels (
  id              TEXT PRIMARY KEY,
  test_run_id     TEXT NOT NULL REFERENCES test_runs(id),
  channel_id      TEXT NOT NULL REFERENCES channels(id),
  status          TEXT NOT NULL DEFAULT 'pending',
  precheck_passed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS test_results (
  id               TEXT PRIMARY KEY,
  test_run_id      TEXT NOT NULL REFERENCES test_runs(id),
  channel_id       TEXT NOT NULL REFERENCES channels(id),
  case_id          TEXT NOT NULL,
  phase            TEXT NOT NULL,
  request_index    INTEGER NOT NULL DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'pending',
  response_text    TEXT,
  finish_reason    TEXT,
  is_truncated     INTEGER NOT NULL DEFAULT 0,
  is_refusal       INTEGER NOT NULL DEFAULT 0,
  refusal_type     TEXT,
  response_time_ms INTEGER,
  error_message    TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS test_run_metrics (
  id                    TEXT PRIMARY KEY,
  test_run_id           TEXT NOT NULL REFERENCES test_runs(id),
  channel_id            TEXT NOT NULL REFERENCES channels(id),
  connectivity_rate     REAL,
  business_refusal_rate REAL,
  truncation_rate       REAL,
  avg_response_time_ms  REAL,
  p95_response_time_ms  REAL,
  total_requests        INTEGER NOT NULL DEFAULT 0,
  successful_requests   INTEGER NOT NULL DEFAULT 0,
  config_summary        TEXT NOT NULL DEFAULT '{}'
);`;

const DB_PATH = join(config.dataDir, "bench.db");

const db = new Database(DB_PATH, { create: true });

// Enable WAL mode for better concurrent read performance
db.exec("PRAGMA journal_mode = WAL");
// Enable foreign key enforcement
db.exec("PRAGMA foreign_keys = ON");

db.exec(schemaSql);

export { db, DB_PATH };
