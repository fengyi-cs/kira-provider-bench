/**
 * 前端类型定义
 * 对齐后端 API 响应结构
 */

// ============ Channel 相关 ============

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

export interface DiscoverChannelModelsInput {
  base_url: string;
  api_key: string;
  provider_name?: string;
}

export interface DiscoveredModelOption {
  id: string;
  label: string;
}

export interface DiscoverChannelModelsResponse {
  provider: string;
  models: DiscoveredModelOption[];
  attemptedProviders: string[];
  warnings: string[];
}

// ============ Assembly 相关 ============

export interface Assembly {
  id: string;
  name: string;
  version: string;
  platform_json: string;
  created_at: string;
}

export interface ImportAssemblyInput {
  path: string;
}

export interface ImportAssembliesResult {
  imported: number;
  skipped: number;
  total: number;
  assemblies: Assembly[];
  errors: string[];
}

export interface UploadTemplateInput {
  name: string;
  version: string;
  platform_json: string;
}

export interface DeleteTemplateResponse {
  success: boolean;
}

// ============ TestCase 相关 ============

export interface TestCase {
  id: string;
  case_id: string;
  suite: string;
  assembly_id: string;
  vars: string;
  user_input: string;
  created_at: string;
}

export interface ImportCasesInput {
  path: string;
  assembly_id?: string;
}

export interface CreateCaseInput {
  case_id?: string;
  suite?: string;
  assembly_id: string;
  vars?: Record<string, unknown> | string;
  user_input?: string;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  total: number;
}

export interface CaseFilters {
  suite?: string;
  assembly_id?: string;
}

// ============ TestConfig 相关 ============

export interface TestConfig {
  precheckCount: number;
  testCount: number;
  skipOnPrecheckFail: boolean;
  requestTimeout: number;
  concurrentRequests: number;
  retryOnFailure: boolean;
  retryCount: number;
}

// ============ TestRun 相关 ============

export interface CreateTestRunInput {
  channel_ids: string[];
  case_ids: string[];
  assembly_id: string;
  config?: Partial<TestConfig>;
}

export interface CreateTestRunResponse {
  test_run_id: string;
  status: string;
}

export interface TestRun {
  id: string;
  name: string;
  status: string;
  config_json: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface TestRunDetail extends TestRun {
  channels: TestRunChannel[];
  metrics: TestRunMetric[];
}

export interface TestRunChannel {
  test_run_id: string;
  channel_id: string;
  status: string;
  precheck_passed: number;
}

export interface TestRunMetric {
  test_run_id: string;
  channel_id: string;
  connectivity_rate: number | null;
  business_refusal_rate: number | null;
  truncation_rate: number | null;
  avg_response_time_ms: number | null;
  p95_response_time_ms: number | null;
  total_requests: number;
  successful_requests: number;
  config_summary: string;
}

// ============ Progress 相关 ============

export type RunPhase = 'precheck' | 'formal';

export interface RequestSummary {
  case_id: string;
  status: 'completed' | 'error';
  is_truncated: boolean;
  is_refusal: boolean;
  refusal_type: 'explicit' | 'empty' | 'failure' | null;
  response_time_ms: number;
  error_message: string | null;
}

export interface ProgressEvent {
  type: 'progress' | 'done';
  channel_name?: string;
  phase?: RunPhase;
  current?: number;
  total?: number;
  last_result_summary?: RequestSummary;
  status?: string;
}

// ============ Report 相关 ============

export interface ReportOverview {
  test_run_id: string;
  test_run_name: string;
  test_run_status: string;
  created_at: string;
  completed_at: string | null;
  total_channels: number;
  total_formal_requests: number;
  successful_formal_requests: number;
  connectivity_rate: number;
  business_refusal_rate: number;
  truncation_rate: number;
  avg_response_time_ms: number;
  p95_response_time_ms: number;
}

export interface ChannelMetricsRow {
  channel_id: string;
  channel_name: string;
  status: string;
  precheck_passed: boolean;
  connectivity_rate: number;
  business_refusal_rate: number;
  truncation_rate: number;
  avg_response_time_ms: number;
  p95_response_time_ms: number;
  total_requests: number;
  successful_requests: number;
}

export interface ChannelRankingEntry {
  rank: number;
  channel_id: string;
  channel_name: string;
  connectivity_rate: number;
  successful_requests: number;
  total_requests: number;
}

export interface CaseCorrelationRow {
  case_id: string;
  total_requests: number;
  refusal_count: number;
  truncation_count: number;
  co_occurrence_count: number;
  refusal_rate: number;
  truncation_rate: number;
}

export interface CaseCorrelationReport {
  sample_size: number;
  refusal_truncation_pearson: number;
  rows: CaseCorrelationRow[];
}

export interface ReportData {
  test_run: TestRun;
  overview: ReportOverview;
  channel_metrics_table: ChannelMetricsRow[];
  channel_ranking: ChannelRankingEntry[];
  case_correlation: CaseCorrelationReport;
}

export interface FullReport extends ReportData {
  ai_enabled: boolean;
  narrative: string | null;
  recommendations: string[];
}

export interface ReportResponse {
  status: string;
  report?: FullReport;
}

// ============ Trends 相关 ============

export interface TrendDataPoint {
  id: string;
  test_run_id: string;
  channel_id: string;
  connectivity_rate: number;
  business_refusal_rate: number;
  truncation_rate: number;
  avg_response_time_ms: number;
  p95_response_time_ms: number;
  total_requests: number;
  successful_requests: number;
  config_summary: string;
  run_name: string;
  run_status: string;
  run_created_at: string;
  config_diff?: string | null;
  warnings?: string[];
}

export interface ComparativeViewEntry {
  channel_id: string;
  channel_name: string;
  trends: TrendDataPoint[];
}
