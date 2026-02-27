import { useState, useEffect, useMemo, useCallback } from 'preact/hooks';
import { getComparativeView } from '../api/trends';
import { listChannels } from '../api/channels';
import type { Channel, ComparativeViewEntry, TrendDataPoint } from '../types';

export type MetricType = 
  | 'connectivity_rate'
  | 'business_refusal_rate'
  | 'truncation_rate'
  | 'avg_response_time_ms'
  | 'p95_response_time_ms';

export interface TrendsFilterState {
  dateRange: [string, string] | null; // [start, end] ISO strings
  selectedChannels: string[];
  metric: MetricType;
}

export function useTrends() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [rawTrends, setRawTrends] = useState<ComparativeViewEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<TrendsFilterState>({
    dateRange: null,
    selectedChannels: [],
    metric: 'connectivity_rate',
  });

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const chs = await listChannels();
      setChannels(chs);
      
      if (chs.length > 0) {
        const chIds = chs.map(c => c.id);
        const trends = await getComparativeView(chIds, 100); // Fetch up to 100 runs per channel
        setRawTrends(trends);
        
        // Initialize selected channels if empty
        setFilters(prev => ({
          ...prev,
          selectedChannels: prev.selectedChannels.length > 0 ? prev.selectedChannels : chIds,
        }));
      } else {
        setRawTrends([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch trends data');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Derive filtered data
  const filteredTrends = useMemo(() => {
    return rawTrends
      .filter(entry => filters.selectedChannels.includes(entry.channel_id))
      .map(entry => {
        let filteredPoints = entry.trends;
        
        if (filters.dateRange) {
          const [start, end] = filters.dateRange;
          const startDate = new Date(start).getTime();
          const endDate = new Date(end).getTime();
          
          filteredPoints = filteredPoints.filter(point => {
            const pointDate = new Date(point.run_created_at).getTime();
            return pointDate >= startDate && pointDate <= endDate;
          });
        }
        
        return {
          ...entry,
          trends: filteredPoints,
        };
      });
  }, [rawTrends, filters]);

  // Flatten data for table
  const tableData = useMemo(() => {
    const rows: (TrendDataPoint & { channel_name: string })[] = [];
    filteredTrends.forEach(entry => {
      entry.trends.forEach(point => {
        rows.push({
          ...point,
          channel_name: entry.channel_name,
        });
      });
    });
    // Sort by date descending by default
    return rows.sort((a, b) => new Date(b.run_created_at).getTime() - new Date(a.run_created_at).getTime());
  }, [filteredTrends]);

  const updateFilters = (updates: Partial<TrendsFilterState>) => {
    setFilters(prev => ({ ...prev, ...updates }));
  };

  return {
    channels,
    isLoading,
    error,
    filters,
    updateFilters,
    filteredTrends,
    tableData,
    refresh: fetchData,
  };
}
