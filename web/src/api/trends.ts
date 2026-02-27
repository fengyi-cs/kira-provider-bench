/**
 * Trends API 客户端
 */

import { get } from './client';
import type { TrendDataPoint, ComparativeViewEntry } from '@/types';

export function getChannelTrends(channelId: string, limit = 20): Promise<TrendDataPoint[]> {
  return get<TrendDataPoint[]>(`/trends?channel_id=${channelId}&limit=${limit}`);
}

export function getComparativeView(channelIds: string[], limit = 20): Promise<ComparativeViewEntry[]> {
  const ids = channelIds.join(',');
  return get<ComparativeViewEntry[]>(`/trends?channel_ids=${ids}&limit=${limit}`);
}

export function getAllTrendsMetrics(limit = 20): Promise<unknown[]> {
  return get<unknown[]>(`/trends?limit=${limit}`);
}
