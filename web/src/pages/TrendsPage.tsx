import { useState } from 'preact/hooks';
import { useTrends, type MetricType } from '../hooks/useTrends';
import { TrendChart } from '../components/TrendChart';
import { Card } from '../components/Card';
import { Select } from '../components/Select';
import { Table, type Column } from '../components/Table';
import { Badge } from '../components/Badge';
import { Loading } from '../components/Loading';
import { EmptyState } from '../components/EmptyState';
import { Button } from '../components/Button';
import type { TrendDataPoint } from '../types';
import { useI18n } from '../i18n';

export function TrendsPage() {
  const { t } = useI18n();
  const {
    channels,
    isLoading,
    error,
    filters,
    updateFilters,
    filteredTrends,
    tableData,
    refresh,
  } = useTrends();

  const [chartType, setChartType] = useState<'line' | 'bar'>('line');
  const [sortKey, setSortKey] = useState<string>('run_created_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const metricOptions = [
    { label: t('trends.metric.connectivity'), value: 'connectivity_rate' },
    { label: t('trends.metric.refusal'), value: 'business_refusal_rate' },
    { label: t('trends.metric.truncation'), value: 'truncation_rate' },
    { label: t('trends.metric.avg'), value: 'avg_response_time_ms' },
    { label: t('trends.metric.p95'), value: 'p95_response_time_ms' },
  ];

  const handleSort = (key: string, direction: 'asc' | 'desc') => {
    setSortKey(key);
    setSortDirection(direction);
  };

  const sortedTableData = [...tableData].sort((a, b) => {
    let valA = a[sortKey as keyof typeof a];
    let valB = b[sortKey as keyof typeof b];

    if (valA === null || valA === undefined) valA = '';
    if (valB === null || valB === undefined) valB = '';

    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  const columns: Column<TrendDataPoint & { channel_name: string }>[] = [
    {
      key: 'run_created_at',
      title: t('trends.column.date'),
      sortable: true,
      render: (item) => new Date(item.run_created_at).toLocaleString(),
    },
    {
      key: 'channel_name',
      title: t('trends.column.channel'),
      sortable: true,
    },
    {
      key: 'connectivity_rate',
      title: t('trends.column.connectivity'),
      sortable: true,
      render: (item) => `${(item.connectivity_rate * 100).toFixed(2)}%`,
    },
    {
      key: 'business_refusal_rate',
      title: t('trends.column.refusal'),
      sortable: true,
      render: (item) => `${(item.business_refusal_rate * 100).toFixed(2)}%`,
    },
    {
      key: 'truncation_rate',
      title: t('trends.column.truncation'),
      sortable: true,
      render: (item) => `${(item.truncation_rate * 100).toFixed(2)}%`,
    },
    {
      key: 'avg_response_time_ms',
      title: t('trends.column.avg'),
      sortable: true,
      render: (item) => item.avg_response_time_ms.toFixed(0),
    },
    {
      key: 'p95_response_time_ms',
      title: t('trends.column.p95'),
      sortable: true,
      render: (item) => item.p95_response_time_ms.toFixed(0),
    },
    {
      key: 'run_status',
      title: t('trends.column.status'),
      sortable: true,
      render: (item) => (
        <Badge variant={item.run_status === 'completed' ? 'success' : 'danger'}>
          {item.run_status === 'completed' ? t('trends.completed') : item.run_status}
        </Badge>
      ),
    },
  ];

  if (isLoading && channels.length === 0) {
    return (
      <div class="flex h-full items-center justify-center">
        <Loading size="lg" text={t('trends.loading')} />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        title={t('trends.loadError')}
        description={error}
        action={{ label: t('common.retry'), onClick: refresh }}
      />
    );
  }

  const channelOptions = channels.map((c) => ({ label: c.name, value: c.id }));

  return (
    <div class="animate-page-transition space-y-6">
      <div class="flex items-center justify-between">
        <h1 class="text-2xl font-bold text-gray-900">{t('trends.title')}</h1>
        <Button variant="secondary" size="sm" onClick={refresh}>{t('common.refresh')}</Button>
      </div>

      <Card>
        <div class="flex flex-wrap gap-4">
          <div class="w-full sm:w-auto">
            <Select
              label={t('trends.channels')}
              options={channelOptions}
              value={filters.selectedChannels}
              onChange={(val) => updateFilters({ selectedChannels: val as string[] })}
              multiple
              placeholder={t('test.channels')}
              fullWidth
            />
          </div>
          <div class="w-full sm:w-auto">
            <Select
              label={t('trends.metric')}
              options={metricOptions}
              value={filters.metric}
              onChange={(val) => updateFilters({ metric: val as MetricType })}
              fullWidth
            />
          </div>
          <div class="flex flex-col gap-1.5 w-full sm:w-auto">
            <label class="text-sm font-medium leading-none text-gray-700" for="trend-start-date">{t('trends.dateRange')}</label>
            <div class="flex flex-col sm:flex-row items-start sm:items-center gap-2">
              <input
                id="trend-start-date"
                type="date"
                class="w-full sm:w-auto rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 transition-[border-color,box-shadow] duration-200 ease-out focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                value={filters.dateRange?.[0]?.split('T')[0] || ''}
                onChange={(e) => {
                  const start = (e.target as HTMLInputElement).value;
                  const end = filters.dateRange?.[1] || new Date().toISOString();
                  updateFilters({
                    dateRange: start ? [new Date(start).toISOString(), end] : null,
                  });
                }}
              />
              <span class="text-gray-500 hidden sm:inline">-</span>
              <input
                id="trend-end-date"
                type="date"
                class="w-full sm:w-auto rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 transition-[border-color,box-shadow] duration-200 ease-out focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                value={filters.dateRange?.[1]?.split('T')[0] || ''}
                onChange={(e) => {
                  const end = (e.target as HTMLInputElement).value;
                  const start = filters.dateRange?.[0] || new Date(0).toISOString();
                  updateFilters({
                    dateRange: end ? [start, new Date(end + 'T23:59:59.999Z').toISOString()] : null,
                  });
                }}
              />
              {filters.dateRange && (
                <button
                  type="button"
                  onClick={() => updateFilters({ dateRange: null })}
                  class="mt-2 text-sm font-medium text-gray-500 transition-colors hover:text-gray-700 sm:mt-0"
                >
                  {t('trends.clear')}
                </button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {filteredTrends.length > 0 ? (
        <>
          <Card
            title={
              <div class="flex items-center justify-between">
                <h3 class="text-lg font-medium text-gray-900">{t('trends.chart')}</h3>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setChartType('line')}
                    class={`rounded px-2 py-1 text-sm ${
                      chartType === 'line' ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:bg-gray-100'
                    }`}
                  >
                    {t('trends.line')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType('bar')}
                    class={`rounded px-2 py-1 text-sm ${
                      chartType === 'bar' ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:bg-gray-100'
                    }`}
                  >
                    {t('trends.bar')}
                  </button>
                </div>
              </div>
            }
          >
            <TrendChart data={filteredTrends} metric={filters.metric} chartType={chartType} />
          </Card>

          <Card title={t('trends.table')} noPadding>
            <Table
              data={sortedTableData}
              columns={columns}
              rowKey={(item) => item.id}
              sortKey={sortKey}
              sortDirection={sortDirection}
              onSort={handleSort}
              className="border-0 rounded-none"
            />
          </Card>
        </>
      ) : (
        <EmptyState
          title={t('trends.noData')}
          description={t('trends.noDataDesc')}
        />
      )}
    </div>
  );
}
