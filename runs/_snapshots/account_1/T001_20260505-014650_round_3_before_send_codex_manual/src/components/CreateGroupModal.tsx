import React, { useState } from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { useCreateGroup } from '../hooks/useApi';
import { ReconciliationDiff } from '../types';

const diffTypeLabels: Record<ReconciliationDiff['diffType'], string> = {
  amount_mismatch: '金额不匹配',
  missing_book: '账面缺失',
  missing_bank: '银行缺失',
  date_mismatch: '日期不匹配',
  duplicate: '重复记录',
};

export function CreateGroupModal() {
  const isOpen = useDashboardStore((s) => s.isCreateGroupModalOpen);
  const selectedDiffs = useDashboardStore((s) => s.createGroupDiffs);
  const setIsOpen = useDashboardStore((s) => s.setIsCreateGroupModalOpen);
  const setSelectedDiffs = useDashboardStore((s) => s.setCreateGroupDiffs);
  const addToast = useDashboardStore((s) => s.addToast);

  const [groupName, setGroupName] = useState('');
  const [error, setError] = useState('');

  const createGroup = useCreateGroup({
    onSuccess: () => {
      addToast({ type: 'success', message: '分组创建成功' });
      handleClose();
    },
    onError: (err) => {
      setError(err.message || '创建分组失败');
      addToast({ type: 'error', message: '创建分组失败' });
    },
  });

  const handleClose = () => {
    setIsOpen(false);
    setSelectedDiffs([]);
    setGroupName('');
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      setError('请输入分组名称');
      return;
    }
    if (selectedDiffs.length === 0) {
      setError('至少需要选择一条差异记录');
      return;
    }
    const firstDiff = selectedDiffs[0];
    createGroup.mutate({
      name: groupName.trim(),
      diffType: firstDiff.diffType,
      diffIds: selectedDiffs.map((d) => d.id),
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col m-4">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h3 className="text-lg font-semibold text-gray-900">创建差异分组</h3>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-gray-100 rounded text-gray-500 hover:text-gray-700"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-auto p-6">
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              分组名称 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="例如：2024年12月手续费差异"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              已选择的差异记录 ({selectedDiffs.length})
            </label>
            <div className="max-h-64 overflow-auto border border-gray-200 rounded-md">
              {selectedDiffs.length === 0 ? (
                <p className="p-4 text-gray-500 text-center">暂无选择的差异记录</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left text-gray-600">描述</th>
                      <th className="px-3 py-2 text-left text-gray-600">类型</th>
                      <th className="px-3 py-2 text-right text-gray-600">差异金额</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedDiffs.map((diff) => (
                      <tr key={diff.id} className="border-t border-gray-100">
                        <td className="px-3 py-2 truncate max-w-xs">{diff.description}</td>
                        <td className="px-3 py-2">{diffTypeLabels[diff.diffType]}</td>
                        <td className="px-3 py-2 text-right text-red-600">
                          {diff.difference ? `¥${Math.abs(diff.difference).toFixed(2)}` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-red-600 text-sm">
              {error}
            </div>
          )}
        </form>

        <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200"
          >
            取消
          </button>
          <button
            type="submit"
            onClick={handleSubmit}
            disabled={createGroup.isPending}
            className="px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {createGroup.isPending ? '创建中...' : '创建分组'}
          </button>
        </div>
      </div>
    </div>
  );
}
