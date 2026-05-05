import React from 'react';
import { useDiffGroups, useUpdateGroup, useDeleteGroup } from '../hooks/useApi';
import { DiffGroup, ReconciliationDiff } from '../types';
import { EmptyState } from './EmptyState';

const groupStatusLabels: Record<DiffGroup['status'], string> = {
  open: '处理中',
  reviewing: '审核中',
  closed: '已关闭',
};

const groupStatusColors: Record<DiffGroup['status'], string> = {
  open: 'bg-blue-100 text-blue-800',
  reviewing: 'bg-yellow-100 text-yellow-800',
  closed: 'bg-gray-100 text-gray-800',
};

const diffTypeLabels: Record<ReconciliationDiff['diffType'], string> = {
  amount_mismatch: '金额不匹配',
  missing_book: '账面缺失',
  missing_bank: '银行缺失',
  date_mismatch: '日期不匹配',
  duplicate: '重复记录',
};

interface DiffGroupListProps {
  onViewGroup: (groupId: string) => void;
}

export function DiffGroupList({ onViewGroup }: DiffGroupListProps) {
  const { data, isLoading, error, refetch } = useDiffGroups({ pageSize: 50 });

  const updateGroup = useUpdateGroup({
    onSuccess: () => {
      // Toast handled in parent or via global state
    },
  });

  const deleteGroup = useDeleteGroup({
    onSuccess: () => {
      // Toast handled in parent or via global state
    },
  });

  const handleStatusChange = (id: string, status: DiffGroup['status']) => {
    updateGroup.mutate({ id, updates: { status } });
  };

  const handleDelete = (id: string) => {
    if (confirm('确定要删除此分组吗？此操作不可撤销。')) {
      deleteGroup.mutate(id);
    }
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

  const groups = data?.items || [];

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between p-4 border-b bg-gray-50">
        <h3 className="font-semibold text-gray-900">差异分组</h3>
        <div className="text-sm text-gray-500">
          共 {data?.total || 0} 个分组
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {groups.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {groups.map((group) => (
              <div
                key={group.id}
                className="bg-white border border-gray-200 rounded-lg shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="p-4 border-b border-gray-100">
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="font-medium text-gray-900 truncate flex-1">
                      {group.name}
                    </h4>
                    <span className={`ml-2 px-2 py-0.5 text-xs rounded ${groupStatusColors[group.status]}`}>
                      {groupStatusLabels[group.status]}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-500">
                    <span className="px-2 py-0.5 bg-gray-100 rounded">
                      {diffTypeLabels[group.diffType]}
                    </span>
                    <span>{group.totalDiffs} 条差异</span>
                  </div>
                </div>

                <div className="p-4">
                  {group.totalAmount !== undefined && (
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm text-gray-500">涉及金额</span>
                      <span className={`font-semibold ${group.totalAmount > 0 ? 'text-red-600' : 'text-green-600'}`}>
                        ¥{Math.abs(group.totalAmount).toFixed(2)}
                      </span>
                    </div>
                  )}
                  <div className="text-xs text-gray-400 mb-4">
                    创建于 {new Date(group.createdAt).toLocaleDateString('zh-CN')}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onViewGroup(group.id)}
                      className="flex-1 px-3 py-1.5 text-sm text-white bg-blue-600 rounded hover:bg-blue-700"
                    >
                      查看详情
                    </button>
                    <select
                      value={group.status}
                      onChange={(e) => handleStatusChange(group.id, e.target.value as DiffGroup['status'])}
                      className="px-2 py-1.5 text-sm border border-gray-300 rounded"
                    >
                      {Object.entries(groupStatusLabels).map(([key, label]) => (
                        <option key={key} value={key}>{label}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => handleDelete(group.id)}
                      disabled={deleteGroup.isPending}
                      className="px-2 py-1.5 text-sm text-red-600 hover:bg-red-50 rounded disabled:opacity-50"
                    >
                      删除
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
