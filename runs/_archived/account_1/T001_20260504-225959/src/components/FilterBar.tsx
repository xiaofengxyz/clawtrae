import React from 'react';
import { useDashboardStore, statusLabels } from '../state/useDashboardStore';
import type { ProcessingStatus, DifferenceType } from '../api/client';

const typeOptions: { value: DifferenceType; label: string }[] = [
  { value: 'amount', label: '金额差异' },
  { value: 'date', label: '日期差异' },
  { value: 'status', label: '状态差异' },
  { value: 'other', label: '其他差异' },
];

const statusOptions: { value: ProcessingStatus; label: string }[] = [
  { value: 'pending', label: '待处理' },
  { value: 'processed', label: '已处理' },
  { value: 'ignored', label: '已忽略' },
  { value: 'reviewed', label: '已复核' },
];

export function FilterBar() {
  const { filters, setFilters, resetFilters, openBatchProcess } = useDashboardStore(
    (state) => ({
      filters: state.filters,
      setFilters: state.setFilters,
      resetFilters: state.resetFilters,
      openBatchProcess: state.openBatchProcess,
    })
  );

  const hasActiveFilters = Object.keys(filters).length > 0;

  return (
    <div className="bg-white rounded-lg shadow-sm p-4 mb-6">
      <div className="flex flex-col lg:flex-row lg:items-center gap-4">
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              处理状态
            </label>
            <select
              value={filters.status ?? ''}
              onChange={(e) =>
                setFilters({
                  status: (e.target.value as ProcessingStatus) || undefined,
                })
              }
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              <option value="">全部状态</option>
              {statusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              差异类型
            </label>
            <select
              value={filters.type ?? ''}
              onChange={(e) =>
                setFilters({
                  type: e.target.value || undefined,
                })
              }
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              <option value="">全部类型</option>
              {typeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              最小金额
            </label>
            <input
              type="number"
              value={filters.minAmount ?? ''}
              onChange={(e) =>
                setFilters({
                  minAmount: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              最大金额
            </label>
            <input
              type="number"
              value={filters.maxAmount ?? ''}
              onChange={(e) =>
                setFilters({
                  maxAmount: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              placeholder="10000.00"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            >
              清除筛选
            </button>
          )}
          <button
            onClick={openBatchProcess}
            className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors flex items-center gap-2"
          >
            <span>⚡</span>
            批量处理
          </button>
        </div>
      </div>

      {hasActiveFilters && (
        <div className="mt-4 pt-4 border-t border-gray-100">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-gray-500">当前筛选:</span>
            {filters.status && (
              <span className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-blue-50 text-blue-700 rounded">
                状态: {statusLabels[filters.status]}
                <button
                  onClick={() => setFilters({ status: undefined })}
                  className="hover:text-blue-900"
                >
                  ✕
                </button>
              </span>
            )}
            {filters.type && (
              <span className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-purple-50 text-purple-700 rounded">
                类型: {typeOptions.find((o) => o.value === filters.type)?.label || filters.type}
                <button
                  onClick={() => setFilters({ type: undefined })}
                  className="hover:text-purple-900"
                >
                  ✕
                </button>
              </span>
            )}
            {filters.minAmount !== undefined && (
              <span className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-green-50 text-green-700 rounded">
                最小金额: ¥{filters.minAmount.toFixed(2)}
                <button
                  onClick={() => setFilters({ minAmount: undefined })}
                  className="hover:text-green-900"
                >
                  ✕
                </button>
              </span>
            )}
            {filters.maxAmount !== undefined && (
              <span className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-orange-50 text-orange-700 rounded">
                最大金额: ¥{filters.maxAmount.toFixed(2)}
                <button
                  onClick={() => setFilters({ maxAmount: undefined })}
                  className="hover:text-orange-900"
                >
                  ✕
                </button>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
