/**
 * TestCase API 客户端
 */

import { get, post } from './client';
import type {
  TestCase,
  ImportCasesInput,
  ImportResult,
  CaseFilters,
  CreateCaseInput,
} from '@/types';

export function listCases(filters?: CaseFilters): Promise<TestCase[]> {
  const params = new URLSearchParams();
  if (filters?.suite) {
    params.append('suite', filters.suite);
  }
  if (filters?.assembly_id) {
    params.append('assembly_id', filters.assembly_id);
  }
  const query = params.toString();
  return get<TestCase[]>(`/cases${query ? `?${query}` : ''}`);
}

export function importCases(input: ImportCasesInput): Promise<ImportResult> {
  return post<ImportResult>('/cases/import', input);
}

export function createCase(input: CreateCaseInput): Promise<TestCase> {
  return post<TestCase>('/cases', input);
}
