import { Card } from './Card';

import { Table, type Column } from './Table';
import type { FullReport, ChannelMetricsRow } from '../types';

export interface ReportCardProps {
  report: FullReport;
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function formatDuration(startedAt: string | null, completedAt: string | null): string {
  if (!startedAt || !completedAt) return '-';
  const start = new Date(startedAt).getTime();
  const end = new Date(completedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '-';
  return `${((end - start) / 1000).toFixed(1)}s`;
}

export function ReportCard({ report }: ReportCardProps) {
  const { overview, channel_metrics_table, narrative, recommendations, test_run } = report;

  const successRate = overview.total_formal_requests > 0
    ? (overview.successful_formal_requests / overview.total_formal_requests) * 100
    : 0;

  const channelColumns: Column<ChannelMetricsRow>[] = [
    {
      key: 'channel_name',
      title: '渠道',
      sortable: true,
    },
    {
      key: 'success_rate',
      title: '成功率',
      sortable: true,
      render: (row) => {
        const rate = row.total_requests > 0 ? (row.successful_requests / row.total_requests) * 100 : 0;
        return <span className="font-medium text-green-600">{formatPercent(rate)}</span>;
      },
    },
    {
      key: 'business_refusal_rate',
      title: '拒绝率',
      sortable: true,
      render: (row) => <span>{formatPercent(row.business_refusal_rate)}</span>,
    },
    {
      key: 'truncation_rate',
      title: '截断率',
      sortable: true,
      render: (row) => <span>{formatPercent(row.truncation_rate)}</span>,
    },
    {
      key: 'ttfb',
      title: 'TTFB',
      render: () => <span className="text-gray-400">-</span>,
    },
    {
      key: 'total_time',
      title: 'Total Time',
      render: () => <span className="text-gray-400">-</span>,
    },
    {
      key: 'tokens_per_sec',
      title: 'Tokens/s',
      render: () => <span className="text-gray-400">-</span>,
    },
  ];

  return (
    <div className="space-y-6">
      {narrative && (
        <div className="bg-blue-50 p-4 rounded-lg border-l-4 border-blue-500">
          <h4 className="text-sm font-medium text-blue-900 mb-2">AI 总结</h4>
          <p className="text-sm text-blue-800 whitespace-pre-wrap">{narrative}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-gray-50">
          <div className="text-center">
            <div className="text-2xl font-bold text-green-600">{formatPercent(successRate)}</div>
            <div className="text-sm text-gray-500 mt-1">Success Rate</div>
          </div>
        </Card>
        <Card className="bg-gray-50">
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">{overview.avg_response_time_ms.toFixed(0)}ms</div>
            <div className="text-sm text-gray-500 mt-1">Average Response Time</div>
          </div>
        </Card>
        <Card className="bg-gray-50">
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">{formatDuration(test_run.started_at, test_run.completed_at)}</div>
            <div className="text-sm text-gray-500 mt-1">Total Duration</div>
          </div>
        </Card>
      </div>

      <Card title="渠道指标">
        <Table
          data={channel_metrics_table}
          columns={channelColumns}
          rowKey={(row) => row.channel_id}
        />
      </Card>

      {recommendations && recommendations.length > 0 && (
        <Card title="优化建议">
          <ul className="list-disc pl-5 space-y-2">
            {recommendations.map((rec, i) => (
              <li key={i} className="text-sm text-gray-700">{rec}</li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
