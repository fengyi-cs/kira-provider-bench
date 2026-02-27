/**
 * Assembly API 客户端
 */

import { get, post } from './client';
import type { Assembly, ImportAssemblyInput } from '@/types';

export function listAssemblies(): Promise<Assembly[]> {
  return get<Assembly[]>('/assemblies');
}

export function getAssembly(id: string): Promise<Assembly> {
  return get<Assembly>(`/assemblies/${id}`);
}

export function importAssembly(input: ImportAssemblyInput): Promise<Assembly> {
  return post<Assembly>('/assemblies/import', input);
}
