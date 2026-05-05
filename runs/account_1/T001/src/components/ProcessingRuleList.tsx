import React, { useState } from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import {
  useProcessingRules,
  useCreateRule,
  useUpdateRule,
  useDeleteRule,
  useExecuteRule,
  useExecuteRules,
} from '../hooks/useApi';
import { ProcessingRule, ReconciliationDiff } from '../types';
import { EmptyState } from './EmptyState';

const actionLabels: Record<ProcessingRule['action'], string> = {
  mark_resolved: '标记已解决',
  mark_ignored: '标记已忽略',
  create_group: '创建分组',
};

const actionColors: Record<ProcessingRule['action'], string> = {
  mark_resolved: 'bg-green-100 text-green-800',
  mark_ignored: 'bg-gray-100 text-gray-800',
  create_group: 'bg-blue-100 text-blue-800',
};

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

export function ProcessingRuleList() {
  const addToast = useDashboardStore((s) => s.addToast);
  const selectedRuleIds = useDashboardStore((s) => s.selectedRuleIds);
  const toggleRuleSelection = useDashboardStore((s) => s.toggleRuleSelection);
  const selectAllRules = useDashboardStore((s) => s.selectAllRules);
  const clearRuleSelection = useDashboardStore((s) => s.clearRuleSelection);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingRule, setEditingRule] = useState<ProcessingRule | null>(null);

  const { data, isLoading, error, refetch } = useProcessingRules();

  const createRule = useCreateRule({
    onSuccess: () => {
      addToast({ type: 'success', message: '规则创建成功' });
      setShowCreateModal(false);
    },
    onError: (err) => {
      addToast({ type: 'error', message: err.message || '创建失败' });
    },
  });

  const updateRule = useUpdateRule({
    onSuccess: () => {
      addToast({ type: 'success', message: '规则更新成功' });
      setEditingRule(null);
    },
    onError: (err) => {
      addToast({ type: 'error', message: err.message || '更新失败' });
    },
  });

  const deleteRule = useDeleteRule({
    onSuccess: () => {
      addToast({ type: 'success', message: '规则已删除' });
    },
    onError: (err) => {
      addToast({ type: 'error', message: err.message || '删除失败' });
    },
  });

  const executeRule = useExecuteRule({
    onSuccess: (result) => {
      addToast({
        type: result.data.errors.length > 0 ? 'warning' : 'success',
        message: `执行完成: 处理 ${result.data.processed} 条${result.data.errors.length > 0 ? `, ${result.data.errors.length} 个错误` : ''}`,
      });
    },
    onError: (err) => {
      addToast({ type: 'error', message: err.message || '执行失败' });
    },
  });

  const executeRules = useExecuteRules({
    onSuccess: (result) => {
      addToast({
        type: result.data.errors.length > 0 ? 'warning' : 'success',
        message: `批量执行完成: 处理 ${result.data.processed} 条${result.data.errors.length > 0 ? `, ${result.data.errors.length} 个错误` : ''}`,
      });
      clearRuleSelection();
    },
    onError: (err) => {
      addToast({ type: 'error', message: err.message || '执行失败' });
    },
  });

  const rules = data?.data || [];

  const allSelected = rules.length > 0 && rules.every((r) => selectedRuleIds.includes(r.id));
  const someSelected = rules.some((r) => selectedRuleIds.includes(r.id));

  const handleSelectAll = () => {
    if (allSelected) {
      clearRuleSelection();
    } else {
      selectAllRules(rules.map((r) => r.id));
    }
  };

  const handleDelete = (id: string) => {
    if (confirm('确定要删除此规则吗？此操作不可撤销。')) {
      deleteRule.mutate(id);
    }
  };

  const handleToggleActive = (rule: ProcessingRule) => {
    updateRule.mutate({
      id: rule.id,
      updates: { isActive: !rule.isActive },
    });
  };

  const handleExecute = (id: string) => {
    if (confirm('确定要执行此规则吗？这将批量处理匹配的差异记录。')) {
      executeRule.mutate(id);
    }
  };

  const handleBatchExecute = () => {
    if (selectedRuleIds.length === 0) return;
    if (confirm(`确定要执行选中的 ${selectedRuleIds.length} 条规则吗？`)) {
      executeRules.mutate(selectedRuleIds);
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

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between p-4 border-b bg-gray-50">
        <div className="flex items-center gap-4">
          <h3 className="font-semibold text-gray-900">处理规则</h3>
          <span className="text-sm text-gray-500">
            共 {rules.length} 条规则
          </span>
        </div>
        <button
          onClick={() => {
            setEditingRule(null);
            setShowCreateModal(true);
          }}
          className="px-4 py-2 text-sm text-white bg-blue-600 rounded hover:bg-blue-700"
        >
          + 新建规则
        </button>
      </div>

      {selectedRuleIds.length > 0 && (
        <div className="flex items-center gap-4 px-4 py-3 bg-blue-50 border-b">
          <span className="text-sm text-blue-700">
            已选择 <strong>{selectedRuleIds.length}</strong> 条规则
          </span>
          <button
            onClick={handleBatchExecute}
            disabled={executeRules.isPending}
            className="px-3 py-1 text-sm text-white bg-green-600 rounded hover:bg-green-700 disabled:opacity-50"
          >
            批量执行
          </button>
          <button
            onClick={clearRuleSelection}
            className="px-3 py-1 text-sm text-gray-500 hover:text-gray-700"
          >
            取消选择
          </button>
        </div>
      )}

      <div className="flex-1 overflow-auto">
        {rules.length === 0 ? (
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
                <th className="px-3 py-2 text-left text-gray-600">规则名称</th>
                <th className="px-3 py-2 text-left text-gray-600">描述</th>
                <th className="px-3 py-2 text-left text-gray-600">匹配条件</th>
                <th className="px-3 py-2 text-left text-gray-600">执行动作</th>
                <th className="px-3 py-2 text-center text-gray-600">状态</th>
                <th className="px-3 py-2 text-center text-gray-600">操作</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr
                  key={rule.id}
                  className={`border-t ${selectedRuleIds.includes(rule.id) ? 'bg-blue-50' : ''}`}
                >
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selectedRuleIds.includes(rule.id)}
                      onChange={() => toggleRuleSelection(rule.id)}
                      className="rounded"
                    />
                  </td>
                  <td className="px-3 py-3 font-medium text-gray-900">
                    {rule.name}
                  </td>
                  <td className="px-3 py-3 text-gray-600 max-w-xs truncate" title={rule.description}>
                    {rule.description}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {rule.criteria.diffType && rule.criteria.diffType.length > 0 && (
                        <span className="px-2 py-0.5 text-xs bg-purple-100 text-purple-700 rounded">
                          类型: {rule.criteria.diffType.map((t) => diffTypeLabels[t]).join(', ')}
                        </span>
                      )}
                      {rule.criteria.minAmount !== undefined && (
                        <span className="px-2 py-0.5 text-xs bg-green-100 text-green-700 rounded">
                          金额 ≥ ¥{rule.criteria.minAmount.toFixed(2)}
                        </span>
                      )}
                      {rule.criteria.maxAmount !== undefined && (
                        <span className="px-2 py-0.5 text-xs bg-orange-100 text-orange-700 rounded">
                          金额 ≤ ¥{rule.criteria.maxAmount.toFixed(2)}
                        </span>
                      )}
                      {rule.criteria.descriptionContains && (
                        <span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-700 rounded">
                          描述包含: {rule.criteria.descriptionContains}
                        </span>
                      )}
                      {rule.criteria.status && rule.criteria.status.length > 0 && (
                        <span className="px-2 py-0.5 text-xs bg-gray-100 text-gray-700 rounded">
                          状态: {rule.criteria.status.map((s) => statusLabels[s]).join(', ')}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <span className={`px-2 py-1 text-xs rounded ${actionColors[rule.action]}`}>
                      {actionLabels[rule.action]}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <button
                      onClick={() => handleToggleActive(rule)}
                      className={`px-2 py-1 text-xs rounded ${
                        rule.isActive
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {rule.isActive ? '已启用' : '已禁用'}
                    </button>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => handleExecute(rule.id)}
                        disabled={executeRule.isPending || !rule.isActive}
                        className="text-green-600 hover:text-green-800 text-xs disabled:opacity-50"
                      >
                        执行
                      </button>
                      <button
                        onClick={() => {
                          setEditingRule(rule);
                          setShowCreateModal(true);
                        }}
                        className="text-blue-600 hover:text-blue-800 text-xs"
                      >
                        编辑
                      </button>
                      <button
                        onClick={() => handleDelete(rule.id)}
                        disabled={deleteRule.isPending}
                        className="text-red-600 hover:text-red-800 text-xs disabled:opacity-50"
                      >
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showCreateModal && (
        <RuleFormModal
          rule={editingRule}
          onClose={() => {
            setShowCreateModal(false);
            setEditingRule(null);
          }}
          onSubmit={(data) => {
            if (editingRule) {
              updateRule.mutate({ id: editingRule.id, updates: data });
            } else {
              createRule.mutate(data);
            }
          }}
          isSubmitting={createRule.isPending || updateRule.isPending}
        />
      )}
    </div>
  );
}

interface RuleFormModalProps {
  rule: ProcessingRule | null;
  onClose: () => void;
  onSubmit: (data: Omit<ProcessingRule, 'id' | 'createdAt'>) => void;
  isSubmitting: boolean;
}

function RuleFormModal({ rule, onClose, onSubmit, isSubmitting }: RuleFormModalProps) {
  const [formData, setFormData] = useState<Omit<ProcessingRule, 'id' | 'createdAt'>>(
    rule
      ? {
          name: rule.name,
          description: rule.description,
          criteria: { ...rule.criteria },
          action: rule.action,
          isActive: rule.isActive,
        }
      : {
          name: '',
          description: '',
          criteria: {},
          action: 'mark_resolved',
          isActive: true,
        }
  );

  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('请输入规则名称');
      return;
    }
    onSubmit(formData);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col m-4">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h3 className="text-lg font-semibold text-gray-900">
            {rule ? '编辑规则' : '新建规则'}
          </h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded text-gray-500"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-auto p-6">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                规则名称 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="例如：小额差异自动忽略"
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                描述
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="规则的详细说明..."
                rows={2}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                匹配条件
              </label>
              <div className="p-4 bg-gray-50 rounded-lg space-y-3">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">差异类型（可选）</label>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(diffTypeLabels).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-1 text-sm">
                        <input
                          type="checkbox"
                          checked={formData.criteria.diffType?.includes(key as ReconciliationDiff['diffType']) || false}
                          onChange={(e) => {
                            const current = formData.criteria.diffType || [];
                            const updated = e.target.checked
                              ? [...current, key as ReconciliationDiff['diffType']]
                              : current.filter((t) => t !== key);
                            setFormData({
                              ...formData,
                              criteria: {
                                ...formData.criteria,
                                diffType: updated.length > 0 ? updated : undefined,
                              },
                            });
                          }}
                          className="rounded"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">最小金额（可选）</label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={formData.criteria.minAmount ?? ''}
                      onChange={(e) => setFormData({
                        ...formData,
                        criteria: {
                          ...formData.criteria,
                          minAmount: e.target.value ? parseFloat(e.target.value) : undefined,
                        },
                      })}
                      className="w-full px-3 py-1.5 border border-gray-300 rounded text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">最大金额（可选）</label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="999999.99"
                      value={formData.criteria.maxAmount ?? ''}
                      onChange={(e) => setFormData({
                        ...formData,
                        criteria: {
                          ...formData.criteria,
                          maxAmount: e.target.value ? parseFloat(e.target.value) : undefined,
                        },
                      })}
                      className="w-full px-3 py-1.5 border border-gray-300 rounded text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-gray-500 mb-1">描述包含（可选）</label>
                  <input
                    type="text"
                    placeholder="例如：手续费、利息"
                    value={formData.criteria.descriptionContains || ''}
                    onChange={(e) => setFormData({
                      ...formData,
                      criteria: {
                        ...formData.criteria,
                        descriptionContains: e.target.value || undefined,
                      },
                    })}
                    className="w-full px-3 py-1.5 border border-gray-300 rounded text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-500 mb-1">状态（可选）</label>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(statusLabels).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-1 text-sm">
                        <input
                          type="checkbox"
                          checked={formData.criteria.status?.includes(key as ReconciliationDiff['status']) || false}
                          onChange={(e) => {
                            const current = formData.criteria.status || [];
                            const updated = e.target.checked
                              ? [...current, key as ReconciliationDiff['status']]
                              : current.filter((s) => s !== key);
                            setFormData({
                              ...formData,
                              criteria: {
                                ...formData.criteria,
                                status: updated.length > 0 ? updated : undefined,
                              },
                            });
                          }}
                          className="rounded"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                执行动作
              </label>
              <select
                value={formData.action}
                onChange={(e) => setFormData({ ...formData, action: e.target.value as ProcessingRule['action'] })}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {Object.entries(actionLabels).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="rounded"
                />
                <span className="text-sm text-gray-700">启用此规则</span>
              </label>
            </div>
          </div>

          {error && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded text-red-600 text-sm">
              {error}
            </div>
          )}
        </form>

        <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded hover:bg-gray-200"
          >
            取消
          </button>
          <button
            type="submit"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="px-4 py-2 text-white bg-blue-600 rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {isSubmitting ? '保存中...' : (rule ? '保存' : '创建')}
          </button>
        </div>
      </div>
    </div>
  );
}
