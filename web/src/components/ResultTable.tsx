import { Fragment } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { Card } from './Card';
import { Badge } from './Badge';
import { Select } from './Select';
import type { CaseCorrelationRow } from '../types';

export interface ResultTableProps {
  data: CaseCorrelationRow[];
  channels: Array<{ id: string; name: string }>;
}

type CaseStatus = 'success' | 'failure' | 'refusal' | 'truncation';

function getStatus(row: CaseCorrelationRow): CaseStatus {
  if (row.refusal_count > 0) return 'refusal';
  if (row.truncation_count > 0) return 'truncation';
  if (row.total_requests > 0) return 'success';
  return 'failure';
}

export function ResultTable({ data, channels }: ResultTableProps) {
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const channelOptions = useMemo(
    () => [
      { label: '全部渠道', value: 'all' },
      ...channels.map((channel) => ({ label: channel.name, value: channel.id })),
    ],
    [channels],
  );

  const filteredData = useMemo(() => {
    const statusFiltered = data.filter((row) => {
      if (statusFilter === 'all') return true;
      return getStatus(row) === statusFilter;
    });

    if (channelFilter !== 'all') {
      return [];
    }

    return statusFiltered;
  }, [channelFilter, data, statusFilter]);

  const toggleRow = (caseId: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(caseId)) {
        next.delete(caseId);
      } else {
        next.add(caseId);
      }
      return next;
    });
  };

  const getStatusBadge = (row: CaseCorrelationRow) => {
    const status = getStatus(row);
    if (status === 'refusal') return <Badge variant="danger" size="sm">拒绝</Badge>;
    if (status === 'truncation') return <Badge variant="warning" size="sm">截断</Badge>;
    if (status === 'success') return <Badge variant="success" size="sm">成功</Badge>;
    return <Badge variant="default" size="sm">失败</Badge>;
  };

  return (
    <Card title="按用例拒答/截断分析 (聚合视图)">
      <div className="mb-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        <Select
          label="渠道过滤"
          options={channelOptions}
          value={channelFilter}
          onChange={(val) => setChannelFilter(val as string)}
        />
        <Select
          label="状态过滤"
          options={[
            { label: '全部', value: 'all' },
            { label: '成功', value: 'success' },
            { label: '失败', value: 'failure' },
            { label: '拒绝', value: 'refusal' },
            { label: '截断', value: 'truncation' },
          ]}
          value={statusFilter}
          onChange={(val) => setStatusFilter(val as string)}
        />
      </div>

      <div className="mb-4 text-sm text-gray-500">
        注：当前后端 API 仅提供跨渠道聚合的 case 统计。选择单个渠道时无法进行准确切片，因此结果为空并保留 fallback 展示。
      </div>

      <div className="w-full overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full min-w-max table-auto text-left text-sm">
          <thead className="bg-gray-50 text-gray-700">
            <tr>
              <th className="px-4 py-3 font-medium">展开</th>
              <th className="px-4 py-3 font-medium">用例 ID</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">响应时间</th>
              <th className="px-4 py-3 font-medium">Token 数</th>
              <th className="px-4 py-3 font-medium">总请求数</th>
              <th className="px-4 py-3 font-medium">拒绝率</th>
              <th className="px-4 py-3 font-medium">截断率</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 text-gray-600">
            {filteredData.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                  暂无数据
                </td>
              </tr>
            ) : (
              filteredData.map((row) => (
                <Fragment key={row.case_id}>
                  <tr className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        title={expandedRows.has(row.case_id) ? '收起详情' : '展开详情'}
                        aria-label={expandedRows.has(row.case_id) ? '收起详情' : '展开详情'}
                        onClick={() => toggleRow(row.case_id)}
                        className="p-1 hover:bg-gray-100 rounded text-gray-500"
                      >
                        <svg
                          className={`w-4 h-4 transition-transform ${expandedRows.has(row.case_id) ? 'rotate-90' : ''}`}
                          aria-hidden="true"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">{row.case_id}</td>
                    <td className="px-4 py-3">{getStatusBadge(row)}</td>
                    <td className="px-4 py-3 text-gray-400">-</td>
                    <td className="px-4 py-3 text-gray-400">-</td>
                    <td className="px-4 py-3">{row.total_requests}</td>
                    <td className="px-4 py-3">{row.refusal_count} ({row.refusal_rate.toFixed(1)}%)</td>
                    <td className="px-4 py-3">{row.truncation_count} ({row.truncation_rate.toFixed(1)}%)</td>
                  </tr>

                  {expandedRows.has(row.case_id) && (
                    <tr className="bg-gray-50/50">
                      <td colSpan={8} className="px-4 py-4">
                        <div className="text-sm text-gray-500 italic p-4 border border-dashed border-gray-200 rounded bg-white">
                          <p className="mb-2 font-medium text-gray-700">详细信息 (Fallback)</p>
                          <p>当前后端 API 仅提供用例维度聚合数据，缺少单次请求响应时间、token 数与完整响应文本。</p>
                          <ul className="list-disc pl-5 mt-2 space-y-1">
                            <li>总请求数: {row.total_requests}</li>
                            <li>拒绝次数: {row.refusal_count} ({row.refusal_rate.toFixed(1)}%)</li>
                            <li>截断次数: {row.truncation_count} ({row.truncation_rate.toFixed(1)}%)</li>
                          </ul>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
