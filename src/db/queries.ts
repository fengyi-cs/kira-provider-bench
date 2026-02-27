import { db } from "./index.ts";

// -- channels --
export const insertChannel = db.prepare(
  `INSERT INTO channels (id, name, provider_name, base_url, api_key, model) VALUES (?, ?, ?, ?, ?, ?)`
);
export const updateChannel = db.prepare(
  `UPDATE channels SET name = ?, provider_name = ?, base_url = ?, api_key = ?, model = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
);
export const getChannel = db.prepare(`SELECT * FROM channels WHERE id = ?`);
export const listChannels = db.prepare(`SELECT * FROM channels ORDER BY created_at DESC`);

// -- assemblies --
export const insertAssembly = db.prepare(
  `INSERT INTO assemblies (id, name, version, platform_json) VALUES (?, ?, ?, ?)`
);
export const getAssembly = db.prepare(`SELECT * FROM assemblies WHERE id = ?`);
export const listAssemblies = db.prepare(`SELECT * FROM assemblies ORDER BY created_at DESC`);
export const deleteAssembly = db.prepare(`DELETE FROM assemblies WHERE id = ?`);
export const deleteTestCasesByAssembly = db.prepare(`DELETE FROM test_cases WHERE assembly_id = ?`);

// -- test_cases --
export const insertTestCase = db.prepare(
  `INSERT INTO test_cases (id, case_id, suite, assembly_id, vars, user_input) VALUES (?, ?, ?, ?, ?, ?)`
);
export const getTestCase = db.prepare(`SELECT * FROM test_cases WHERE id = ?`);
export const listTestCasesByAssembly = db.prepare(
  `SELECT * FROM test_cases WHERE assembly_id = ? ORDER BY created_at DESC`
);

// -- test_runs --
export const insertTestRun = db.prepare(
  `INSERT INTO test_runs (id, name, status, config_json) VALUES (?, ?, ?, ?)`
);
export const getTestRun = db.prepare(`SELECT * FROM test_runs WHERE id = ?`);
export const updateTestRunStatus = db.prepare(
  `UPDATE test_runs SET status = ?, completed_at = ? WHERE id = ?`
);
export const listTestRuns = db.prepare(`SELECT * FROM test_runs ORDER BY created_at DESC`);

// -- test_run_channels --
export const insertTestRunChannel = db.prepare(
  `INSERT INTO test_run_channels (id, test_run_id, channel_id, status, precheck_passed) VALUES (?, ?, ?, ?, ?)`
);
export const updateTestRunChannel = db.prepare(
  `UPDATE test_run_channels SET status = ?, precheck_passed = ? WHERE id = ?`
);
export const listTestRunChannels = db.prepare(
  `SELECT * FROM test_run_channels WHERE test_run_id = ?`
);

// -- test_results --
export const insertTestResult = db.prepare(
  `INSERT INTO test_results (id, test_run_id, channel_id, case_id, phase, request_index, status) VALUES (?, ?, ?, ?, ?, ?, ?)`
);
export const getTestResult = db.prepare(`SELECT * FROM test_results WHERE id = ?`);
export const updateTestResult = db.prepare(
  `UPDATE test_results SET status = ?, response_text = ?, finish_reason = ?, is_truncated = ?, is_refusal = ?, refusal_type = ?, response_time_ms = ?, error_message = ? WHERE id = ?`
);
export const listTestResultsByRun = db.prepare(
  `SELECT * FROM test_results WHERE test_run_id = ? ORDER BY created_at DESC`
);

// -- test_run_metrics --
export const insertTestRunMetric = db.prepare(
  `INSERT INTO test_run_metrics (id, test_run_id, channel_id, connectivity_rate, business_refusal_rate, truncation_rate, avg_response_time_ms, p95_response_time_ms, total_requests, successful_requests, config_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
export const getTestRunMetric = db.prepare(
  `SELECT * FROM test_run_metrics WHERE test_run_id = ? AND channel_id = ?`
);
export const listTestRunMetricsByRun = db.prepare(
  `SELECT * FROM test_run_metrics WHERE test_run_id = ?`
);
