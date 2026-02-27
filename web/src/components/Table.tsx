import type { ComponentChildren } from 'preact';

export interface Column<T> {
  key: string;
  title: string;
  render?: (item: T) => ComponentChildren;
  sortable?: boolean;
}

export interface TableProps<T> {
  data: T[];
  columns: Column<T>[];
  rowKey: (item: T) => string;
  onSort?: (key: string, direction: 'asc' | 'desc') => void;
  sortKey?: string;
  sortDirection?: 'asc' | 'desc';
  selectable?: boolean;
  selectedKeys?: string[];
  onSelectChange?: (keys: string[]) => void;
  emptyText?: string;
  className?: string;
}

export function Table<T>({
  data,
  columns,
  rowKey,
  onSort,
  sortKey,
  sortDirection,
  selectable = false,
  selectedKeys = [],
  onSelectChange,
  emptyText = '暂无数据',
  className = '',
}: TableProps<T>) {
  const handleSort = (key: string) => {
    if (!onSort) return;
    if (sortKey === key) {
      onSort(key, sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      onSort(key, 'asc');
    }
  };

  const handleSelectAll = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.checked) {
      onSelectChange?.(data.map(rowKey));
    } else {
      onSelectChange?.([]);
    }
  };

  const handleSelectRow = (key: string, checked: boolean) => {
    if (checked) {
      onSelectChange?.([...selectedKeys, key]);
    } else {
      onSelectChange?.(selectedKeys.filter((k) => k !== key));
    }
  };

  const allSelected = data.length > 0 && selectedKeys.length === data.length;
  const someSelected = selectedKeys.length > 0 && selectedKeys.length < data.length;

  return (
    <div className={`w-full overflow-x-auto rounded-lg border border-gray-200 bg-white ${className}`}>
      <table className="w-full min-w-max table-auto text-left text-sm">
        <thead className="bg-gray-50 text-gray-700">
          <tr>
            {selectable && (
              <th className="w-12 px-4 py-3">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected;
                  }}
                  onChange={handleSelectAll}
                />
              </th>
            )}
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-4 py-3 font-medium ${col.sortable ? 'cursor-pointer hover:bg-gray-100' : ''}`}
                onClick={() => col.sortable && handleSort(col.key)}
              >
                <div className="flex items-center gap-1">
                  {col.title}
                  {col.sortable && (
                    <div className="flex flex-col">
                      <svg
                        className={`h-3 w-3 ${sortKey === col.key && sortDirection === 'asc' ? 'text-blue-600' : 'text-gray-400'}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                      </svg>
                      <svg
                        className={`-mt-1 h-3 w-3 ${sortKey === col.key && sortDirection === 'desc' ? 'text-blue-600' : 'text-gray-400'}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  )}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 text-gray-600">
          {data.length === 0 ? (
            <tr>
              <td
                colSpan={selectable ? columns.length + 1 : columns.length}
                className="px-4 py-8 text-center text-gray-500"
              >
                {emptyText}
              </td>
            </tr>
          ) : (
            data.map((item) => {
              const key = rowKey(item);
              const isSelected = selectedKeys.includes(key);

              return (
                <tr
                  key={key}
                  className={`hover:bg-gray-50 ${isSelected ? 'bg-blue-50/50' : ''}`}
                >
                  {selectable && (
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        checked={isSelected}
                        onChange={(e) => handleSelectRow(key, (e.target as HTMLInputElement).checked)}
                      />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-3">
                      {col.render ? col.render(item) : String(item[col.key as keyof T] ?? '')}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
