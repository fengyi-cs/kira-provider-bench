/**
 * TestRun API 客户端
 */

import { get, post, createSSEConnection } from './client';
import type {
  TestRun,
  TestRunDetail,
  CreateTestRunInput,
  CreateTestRunResponse,
  ProgressEvent,
  ReportResponse,
} from '@/types';

export function listTestRuns(): Promise<TestRun[]> {
  return get<TestRun[]>('/test-runs');
}

export function getTestRunDetail(id: string): Promise<TestRunDetail> {
  return get<TestRunDetail>(`/test-runs/${id}`);
}

export function createTestRun(input: CreateTestRunInput): Promise<CreateTestRunResponse> {
  return post<CreateTestRunResponse>('/test-runs', input);
}

export function getTestRunReport(id: string): Promise<ReportResponse> {
  return get<ReportResponse>(`/test-runs/${id}/report`);
}

export function subscribeTestRunProgress(
  id: string,
  onProgress: (event: ProgressEvent) => void,
  onError?: (error: Event) => void,
): EventSource {
  return createSSEConnection(`/test-runs/${id}/progress`, (data) => onProgress(data as ProgressEvent), onError);
}
