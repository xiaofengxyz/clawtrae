import React, { useMemo } from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { useReconciliationDiffs, useBatchUpdateDiffs, useUpdateDiff } from '../hooks/useApi';
import { ReconciliationDiff, Attachment } from '../types';
import { EmptyState } from './EmptyState';

const diffTypeLabels: Record<ReconciliationDiff['diffType'], string> = {
  amount_mismatch: '金额不匹配',
  missing_book: '账面缺失',
  missing_bank: '银行缺失',
  date_mismatch: '日期不匹配',
  duplicate: '重复记录',
};

const statusLabels: Record<ReconciliationDiff['status'], string> = {
  pending: '待处理',
  reviewed: '已查看',
  resolved: '已解决',
  ignored: '已忽略',
};

const statusColors: Record<ReconciliationDiff['status'], string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  reviewed: 'bg-blue-100 text-blue-800',
  resolved: 'bg-green-100 text-green-800',
  ignored: 'bg-gray-100 text-gray-800',
};

const diffTypeColors: Record<ReconciliationDiff['diffType'], string> = {
  amount_mismatch: 'bg-red-50 border-red-200',
  missing_book: 'bg-orange-50 border-orange-200',
  missing_bank: 'bg-purple-50 border-purple-200',
  date_mismatch: 'bg-yellow-50 border-yellow-200',
  duplicate: 'bg-pink-50 border-pink-200',
};

interface DiffListProps {
  onPreviewAttachment: (attachment: Attachment) => void;
  onCreateGroup: (diffs: ReconciliationDiff[]) => void;
}

export function DiffList({ onPreviewAttachment, onCreateGroup }: DiffListProps) {
  const filter = useDashboardStore((s) => s.diffFilter);
  const selectedDiffIds = useDashboardStore((s) => s.selectedDiffIds);
  const toggleDiffSelection = useDashboardStore((s) => s.toggleDiffSelection);
  const selectAllDiffs = useDashboardStore((s) => s.selectAllDiffs);
  const clearDiffSelection = useDashboardStore((s) => s.clearDiffSelection);
  const setDiffFilter = useDashboardStore((s) => s.setDiffFilter);
  const addToast = useDashboardStore((s) => s.addToast);

  const { data, isLoading, error, refetch } = useReconciliationDiffs({
    ...filter,
    pageSize: 50,
  });

  const batchUpdate = useBatchUpdateDiffs({
    onSuccess: (result, variables) => {
      const requestedCount = variables.ids.length;
      const updatedCount = result.data.updated;

      if (updatedCount === requestedCount) {
        addToast({ type: 'success', message: `已批量处理 ${updatedCount} 条记录` });
        clearDiffSelection();
      } else if (updatedCount === 0) {
        addToast({ type: 'error', message: '批量操作失败，所有记录均未更新' });
      } else {
        addToast({
          type: 'warning',
          message: `部分成功：已处理 ${updatedCount}/${requestedCount} 条记录，${requestedCount - updatedCount} 条处理失败`,
        });
      }
    },
    onError: (err) => {
      addToast({ type: 'error', message: err.message || '批量操作失败' });
    },
  });

  const updateDiff = useUpdateDiff({
    onSuccess: () => {
      addToast({ type: 'success', message: '状态已更新' });
    },
    onError: (err) => {
      addToast({ type: 'error', message: err.message || '更新失败' });
    },
  });

  const filteredDiffs = useMemo(() => {
    if (!data?.items) return [];
    let items = data.items;
    if (filter.searchText) {
      const search = filter.searchText.toLowerCase();
      items = items.filter(
        (diff) =>
          diff.description.toLowerCase().includes(search) ||
          diff.id.toLowerCase().includes(search)
      );
    }
    return items;
  }, [data?.items, filter.searchText]);

  const allSelected = filteredDiffs.length > 0 && filteredDiffs.every((d) => selectedDiffIds.includes(d.id));
  const someSelected = filteredDiffs.some((d) => selectedDiffIds.includes(d.id));

  const handleSelectAll = () => {
    if (allSelected) {
      clearDiffSelection();
    } else {
      selectAllDiffs(filteredDiffs.map((d) => d.id));
    }
  };

  const handleBatchMarkResolved = () => {
    if (selectedDiffIds.length === 0) return;
    batchUpdate.mutate({
      ids: selectedDiffIds,
      updates: { status: 'resolved' },
    });
  };

  const handleBatchMarkIgnored = () => {
    if (selectedDiffIds.length === 0) return;
    batchUpdate.mutate({
      ids: selectedDiffIds,
      updates: { status: 'ignored' },
    });
  };

  const handleCreateGroup = () => {
    const selectedDiffs = filteredDiffs.filter((d) => selectedDiffIds.includes(d.id));
    if (selectedDiffs.length === 0) return;
    const sameType = selectedDiffs.every((d) => d.diffType === selectedDiffs[0].diffType);
    if (!sameType) {
      addToast({ type: 'warning', message: '请选择相同类型的差异进行分组' });
      return;
    }
    onCreateGroup(selectedDiffs);
  };

  const handleStatusChange = (id: string, status: ReconciliationDiff['status']) => {
    updateDiff.mutate({ id, updates: { status } });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <div className="text-red-500">加载失败: {error.message}</div>
        <button
          onClick={() => refetch()}
          className="px-4 py-2 text-blue-600 hover:bg-blue-50 rounded"
        >
          重试
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-wrap items-center gap-4 p-4 border-b bg-gray-50">
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600">状态:</label>
          <select
            value={filter.status || ''}
            onChange={(e) => setDiffFilter({ status: (e.target.value as ReconciliationDiff['status']) || undefined })}
            className="px-3 py-1.5 border border-gray-300 rounded text-sm"
          >
            <option value="">全部</option>
            {Object.entries(statusLabels).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600">类型:</label>
          <select
            value={filter.diffType || ''}
            onChange={(e) => setDiffFilter({ diffType: (e.target.value as ReconciliationDiff['diffType']) || undefined })}
            className="px-3 py-1.5 border border-gray-300 rounded text-sm"
          >
            <option value="">全部</option>
            {Object.entries(diffTypeLabels).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </div>

        <div className="flex-1 flex items-center gap-2">
          <input
            type="text"
            placeholder="搜索描述或ID..."
            value={filter.searchText || ''}
            onChange={(e) => setDiffFilter({ searchText: e.target.value })}
            className="px-3 py-1.5 border border-gray-300 rounded text-sm w-64"
          />
        </div>
      </div>

      {selectedDiffIds.length > 0 && (
        <div className="flex items-center gap-4 px-4 py-3 bg-blue-50 border-b">
          <span className="text-sm text-blue-700">
            已选择 <strong>{selectedDiffIds.length}</strong> 条记录
          </span>
          <button
            onClick={handleBatchMarkResolved}
            disabled={batchUpdate.isPending}
            className="px-3 py-1 text-sm text-white bg-green-600 rounded hover:bg-green-700 disabled:opacity-50"
          >
            标记已解决
          </button>
          <button
            onClick={handleBatchMarkIgnored}
            disabled={batchUpdate.isPending}
            className="px-3 py-1 text-sm text-gray-700 bg-gray-200 rounded hover:bg-gray-300 disabled:opacity-50"
          >
            标记已忽略
          </button>
          <button
            onClick={handleCreateGroup}
            className="px-3 py-1 text-sm text-white bg-blue-600 rounded hover:bg-blue-700"
          >
            创建分组
          </button>
          <button
            onClick={clearDiffSelection}
            className="px-3 py-1 text-sm text-gray-500 hover:text-gray-700"
          >
            取消选择
          </button>
        </div>
      )}

      <div className="flex-1 overflow-auto">
        {filteredDiffs.length === 0 ? (
          <EmptyState />
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-100 sticky top-0">
              <tr>
                <th className="px-3 py-2 text-left">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => el && (el.indeterminate = someSelected && !allSelected)}
                    onChange={handleSelectAll}
                    className="rounded"
                  />
                </th>
                <th className="px-3 py-2 text-left text-gray-600">类型</th>
                <th className="px-3 py-2 text-left text-gray-600">描述</th>
                <th className="px-3 py-2 text-right text-gray-600">账面金额</th>
                <th className="px-3 py-2 text-right text-gray-600">银行金额</th>
                <th className="px-3 py-2 text-right text-gray-600">差异</th>
                <th className="px-3 py-2 text-center text-gray-600">附件</th>
                <th className="px-3 py-2 text-center text-gray-600">状态</th>
                <th className="px-3 py-2 text-center text-gray-600">操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredDiffs.map((diff) => (
                <tr
                  key={diff.id}
                  className={`border-t ${selectedDiffIds.includes(diff.id) ? 'bg-blue-50' : ''}`}
                >
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selectedDiffIds.includes(diff.id)}
                      onChange={() => toggleDiffSelection(diff.id)}
                      className="rounded"
                    />
                  </td>
                  <td className="px-3 py-3">
                    <span className={`inline-block px-2 py-1 text-xs rounded border ${diffTypeColors[diff.diffType]}`}>
                      {diffTypeLabels[diff.diffType]}
                    </span>
                  </td>
                  <td className="px-3 py-3 max-w-xs truncate" title={diff.description}>
                    {diff.description}
                    {diff.groupId && (
                      <span className="ml-2 text-xs text-gray-400">(已分组)</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right text-gray-600">
                    {diff.bookAmount !== undefined ? `¥${diff.bookAmount.toFixed(2)}` : '-'}
                  </td>
                  <td className="px-3 py-3 text-right text-gray-600">
                    {diff.bankAmount !== undefined ? `¥${diff.bankAmount.toFixed(2)}` : '-'}
                  </td>
                  <td className="px-3 py-3 text-right">
                    {diff.difference !== undefined ? (
                      <span className={diff.difference > 0 ? 'text-red-600' : 'text-green-600'}>
                        ¥{Math.abs(diff.difference).toFixed(2)}
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="px-3 py-3 text-center">
                    {diff.attachments.length > 0 ? (
                      <div className="flex items-center justify-center gap-1">
                        {diff.attachments.slice(0, 3).map((att) => (
                          <button
                            key={att.id}
                            onClick={() => onPreviewAttachment(att)}
                            className="text-blue-600 hover:text-blue-800 text-xs"
                            title={att.name}
                          >
                            📎
                          </button>
                        ))}
                        {diff.attachments.length > 3 && (
                          <span className="text-xs text-gray-400">+{diff.attachments.length - 3}</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-gray-300">-</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <select
                      value={diff.status}
                      onChange={(e) => handleStatusChange(diff.id, e.target.value as ReconciliationDiff['status'])}
                      className={`px-2 py-1 text-xs rounded border-0 ${statusColors[diff.status]}`}
                    >
                      {Object.entries(statusLabels).map(([key, label]) => (
                        <option key={key} value={key}>{label}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <button
                      onClick={() => toggleDiffSelection(diff.id)}
                      className="text-blue-600 hover:text-blue-800 text-xs"
                    >
                      选择
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex items-center justify-between px-4 py-3 border-t bg-gray-50 text-sm text-gray-600">
        <span>共 {data?.total || 0} 条记录</span>
        <span>当前显示 {filteredDiffs.length} 条</span>
      </div>
    </div>
  );
}
