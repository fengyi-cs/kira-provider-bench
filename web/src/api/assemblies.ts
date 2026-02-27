/**
 * Assembly API 客户端
 */

import { get, post } from './client';
import type {
  Assembly,
  DeleteTemplateResponse,
  ImportAssemblyInput,
  ImportAssembliesResult,
  UploadTemplateInput,
} from '@/types';

export function listAssemblies(): Promise<Assembly[]> {
  return get<Assembly[]>('/assemblies');
}

export function getAssembly(id: string): Promise<Assembly> {
  return get<Assembly>(`/assemblies/${id}`);
}

export function importAssembly(input: ImportAssemblyInput): Promise<ImportAssembliesResult> {
  return post<ImportAssembliesResult>('/assemblies/import', input);
}

export function uploadTemplate(input: UploadTemplateInput): Promise<Assembly> {
  return post<Assembly>('/assemblies/upload', input);
}

export function deleteTemplate(id: string): Promise<DeleteTemplateResponse> {
  return fetch(`/api/assemblies/${id}`, { method: 'DELETE' }).then(async (res) => {
    if (!res.ok) {
      const body = await res.text();
      throw new Error(body || `Failed to delete template (${res.status})`);
    }
    return res.json() as Promise<DeleteTemplateResponse>;
  });
}
