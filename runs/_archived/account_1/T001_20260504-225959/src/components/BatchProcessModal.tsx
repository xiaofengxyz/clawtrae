import React, { useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useDashboardStore } from '../state/useDashboardStore';
import { differenceApiToUse, type Difference, type ProcessingStatus, type DifferenceType } from '../api';
import { EmptyState } from './EmptyState';

const statusOptions: { value: ProcessingStatus; label: string }[] = [
  { value: 'pending', label: '待处理' },
  { value: 'processed', label: '已处理' },
  { value: 'ignored', label: '已忽略' },
  { value: 'reviewed', label: '已复核' },
];

const typeOptions: { value: DifferenceType; label: string }[] = [
  { value: 'amount', label: '金额差异' },
  { value: 'date', label: '日期差异' },
  { value: 'status', label: '状态差异' },
  { value: 'other', label: '其他差异' },
];

export function BatchProcessModal() {
  const queryClient = useQueryClient();
  
  const {
    batchProcess,
    closeBatchProcess,
    setBatchRule,
    setBatchPreviewCount,
    setBatchLoading,
    setBatchError,
    addNotification,
  } = useDashboardStore((state) => ({
    batchProcess: state.batchProcess,
    closeBatchProcess: state.closeBatchProcess,
    setBatchRule: state.setBatchRule,
    setBatchPreviewCount: state.setBatchPreviewCount,
    setBatchLoading: state.setBatchLoading,
    setBatchError: state.setBatchError,
    addNotification: state.addNotification,
  }));

  const { isOpen, rule, previewCount, loading, error } = batchProcess;

  const { data: differencesData, isLoading: loadingDifferences } = useQuery({
    queryKey: ['differences', 'all'],
    queryFn: () => differenceApiToUse.getDifferences({ pageSize: 1000 }),
    enabled: isOpen,
  });

  const matchedCount = useMemo(() => {
    if (!differencesData?.data) return 0;
    
    return differencesData.data.filter((diff) => {
      if (rule.minAmount !== undefined && diff.amount < rule.minAmount) return false;
      if (rule.maxAmount !== undefined && diff.amount > rule.maxAmount) return false;
      if (rule.status && diff.status !== rule.status) return false;
      if (rule.differenceType && diff.type !== rule.differenceType) return false;
      return true;
    }).length;
  }, [differencesData?.data, rule]);

  useEffect(() => {
    if (isOpen) {
      setBatchPreviewCount(matchedCount);
    }
  }, [isOpen, matchedCount, setBatchPreviewCount]);

  const batchMutation = useMutation({
    mutationFn: () => differenceApiToUse.batchUpdateStatus(rule),
    onMutate: () => {
      setBatchLoading(true);
      setBatchError(null);
    },
    onSuccess: (result) => {
      addNotification({
        type: 'success',
        message: `批量处理完成，共更新 ${result.updated} 条记录`,
      });
      queryClient.invalidateQueries({ queryKey: ['differences'] });
      closeBatchProcess();
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : '批量处理失败';
      setBatchError(message);
      addNotification({
        type: 'error',
        message: `批量处理失败: ${message}`,
      });
    },
    onSettled: () => {
      setBatchLoading(false);
    },
  });

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      closeBatchProcess();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (matchedCount === 0) {
      addNotification({
        type: 'warning',
        message: '没有符合条件的记录需要处理',
      });
      return;
    }
    if (!rule.name.trim()) {
      setBatchError('请输入规则名称');
      return;
    }
    batchMutation.mutate();
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-process-title"
    >
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b">
          <h2 id="batch-process-title" className="text-lg font-semibold">
            批量标记已处理
          </h2>
          <button
            onClick={closeBatchProcess}
            className="flex-shrink-0 p-2 hover:bg-gray-100 rounded-lg transition-colors"
            aria-label="关闭"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-auto">
          <div className="p-4 space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                规则名称 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={rule.name}
                onChange={(e) => setBatchRule({ name: e.target.value })}
                placeholder="例如：小额差异自动处理"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  最小金额
                </label>
                <input
                  type="number"
                  value={rule.minAmount ?? ''}
                  onChange={(e) =>
                    setBatchRule({
                      minAmount: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  最大金额
                </label>
                <input
                  type="number"
                  value={rule.maxAmount ?? ''}
                  onChange={(e) =>
                    setBatchRule({
                      maxAmount: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  placeholder="100.00"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                当前状态（可选）
              </label>
              <select
                value={rule.status ?? ''}
                onChange={(e) =>
                  setBatchRule({
                    status: (e.target.value as ProcessingStatus) || undefined,
                  })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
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
              <label className="block text-sm font-medium text-gray-700 mb-1">
                差异类型（可选）
              </label>
              <select
                value={rule.differenceType ?? ''}
                onChange={(e) =>
                  setBatchRule({
                    differenceType: (e.target.value as DifferenceType) || undefined,
                  })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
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
              <label className="block text-sm font-medium text-gray-700 mb-1">
                处理动作
              </label>
              <select
                value={rule.action}
                onChange={(e) =>
                  setBatchRule({
                    action: e.target.value as 'mark_processed' | 'mark_ignored',
                  })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="mark_processed">标记为已处理</option>
                <option value="mark_ignored">标记为已忽略</option>
              </select>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h3 className="text-sm font-medium text-blue-800 mb-2">匹配预览</h3>
              {loadingDifferences ? (
                <div className="flex items-center gap-2 text-blue-600">
                  <div className="animate-spin w-4 h-4 border-2 border-blue-200 border-blue-500 rounded-full" />
                  <span>正在统计...</span>
                </div>
              ) : (
                <p className="text-blue-700">
                  共匹配 <span className="font-bold">{matchedCount}</span> 条记录
                  {matchedCount === 0 && (
                    <span className="block text-sm mt-1 text-blue-600">
                      请调整筛选条件以匹配需要处理的记录
                    </span>
                  )}
                </p>
              )}
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-red-700">{error}</p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 p-4 border-t">
            <button
              type="button"
              onClick={closeBatchProcess}
              disabled={loading || batchMutation.isPending}
              className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading || batchMutation.isPending || matchedCount === 0}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {(loading || batchMutation.isPending) && (
                <div className="animate-spin w-4 h-4 border-2 border-white border-opacity-30 border-white rounded-full" />
              )}
              {loading || batchMutation.isPending ? '处理中...' : '确认批量处理'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
