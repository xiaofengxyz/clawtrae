import React, { useCallback, useState } from 'react';
import {
  useRules,
  useRunRule,
  useDifferences,
  useBatchMarkResolved,
  useSelectionStore,
  useUIStore,
} from '../hooks';
import {
  getRuleApplicationPreview,
  validateRule,
} from '../utils';
import {
  ProcessingRule,
  ResolutionType,
  BatchOperationResult,
  Id,
} from '../types';

interface BatchOperationPanelProps {
  selectedIds?: Id[];
  onComplete?: (result: BatchOperationResult) => void;
}

const RuleCard: React.FC<{
  rule: ProcessingRule;
  onPreview: () => void;
  onRun: (dryRun: boolean) => void;
  isRunning: boolean;
}> = ({ rule, onPreview, onRun, isRunning }) => {
  return (
    <div className={`p-4 rounded-lg border ${rule.isActive ? 'border-blue-200 bg-blue-50' : 'border-gray-200 bg-gray-50 opacity-60'}`}>
      <div className="flex items-start justify-between mb-2">
        <div>
          <h4 className="font-semibold text-gray-900">{rule.name}</h4>
          {rule.description && (
            <p className="text-sm text-gray-600 mt-1">{rule.description}</p>
          )}
        </div>
        <span className={`px-2 py-1 text-xs rounded-full ${rule.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
          {rule.isActive ? '已启用' : '已禁用'}
        </span>
      </div>
      
      <div className="text-sm text-gray-600 mb-3">
        <div className="flex items-center gap-2">
          <span>优先级: {rule.priority}</span>
          {rule.lastRunAt && (
            <span>最后运行: {new Date(rule.lastRunAt).toLocaleString()}</span>
          )}
        </div>
      </div>
      
      <div className="flex items-center gap-2">
        <button
          onClick={onPreview}
          disabled={!rule.isActive}
          className="px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-100 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          预览
        </button>
        <button
          onClick={() => onRun(false)}
          disabled={!rule.isActive || isRunning}
          className="px-3 py-1.5 text-sm bg-blue-600 text-white hover:bg-blue-700 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
        >
          {isRunning && (
            <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white"></div>
          )}
          运行规则
        </button>
        <button
          onClick={() => onRun(true)}
          disabled={!rule.isActive || isRunning}
          className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded transition-colors disabled:opacity-50"
        >
          试运行
        </button>
      </div>
    </div>
  );
};

const PreviewModal: React.FC<{
  rule: ProcessingRule;
  affectedCount: number;
  affectedIds: Id[];
  totalAmount: number;
  onClose: () => void;
  onConfirm: () => void;
  isRunning: boolean;
}> = ({ rule, affectedCount, totalAmount, onClose, onConfirm, isRunning }) => {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-md p-6">
        <h3 className="text-lg font-semibold mb-4">规则预览 - {rule.name}</h3>
        
        <div className="space-y-4 mb-6">
          <div className="flex justify-between items-center p-3 bg-gray-50 rounded">
            <span className="text-gray-600">影响差异数量</span>
            <span className="font-semibold text-lg">{affectedCount} 条</span>
          </div>
          <div className="flex justify-between items-center p-3 bg-gray-50 rounded">
            <span className="text-gray-600">涉及金额</span>
            <span className="font-semibold text-lg">¥{totalAmount.toFixed(2)}</span>
          </div>
          <div className="flex justify-between items-center p-3 bg-gray-50 rounded">
            <span className="text-gray-600">操作类型</span>
            <span className="font-semibold">
              {rule.action.type === 'mark_resolved' ? '标记已解决' :
               rule.action.type === 'mark_ignored' ? '标记忽略' :
               `分配给 ${rule.action.assignee || '未知'}`}
            </span>
          </div>
        </div>
        
        <div className="flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded transition-colors"
          >
            取消
          </button>
          <button
            onClick={onConfirm}
            disabled={isRunning || affectedCount === 0}
            className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isRunning && (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
            )}
            确认执行
          </button>
        </div>
      </div>
    </div>
  );
};

const ManualSelectionPanel: React.FC<{
  selectedIds: Id[];
  onMarkResolved: (ids: Id[], resolutionType: ResolutionType, note?: string) => void;
  isProcessing: boolean;
}> = ({ selectedIds, onMarkResolved, isProcessing }) => {
  const [resolutionType, setResolutionType] = useState<ResolutionType>('ignore');
  const [note, setNote] = useState('');

  if (selectedIds.length === 0) {
    return (
      <div className="p-4 text-center text-gray-500 bg-gray-50 rounded-lg">
        请选择要标记的差异项
      </div>
    );
  }

  return (
    <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
      <h4 className="font-semibold text-blue-900 mb-3">
        已选择 {selectedIds.length} 条差异
      </h4>
      
      <div className="space-y-3 mb-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            处理方式
          </label>
          <select
            value={resolutionType}
            onChange={(e) => setResolutionType(e.target.value as ResolutionType)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ignore">忽略</option>
            <option value="adjustment">调整</option>
            <option value="write_off">核销</option>
            <option value="match">匹配</option>
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            备注 (可选)
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="输入处理备注..."
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            rows={2}
          />
        </div>
      </div>
      
      <button
        onClick={() => onMarkResolved(selectedIds, resolutionType, note || undefined)}
        disabled={isProcessing}
        className="w-full px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {isProcessing && (
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
        )}
        批量标记已处理
      </button>
    </div>
  );
};

export const BatchOperationPanel: React.FC<BatchOperationPanelProps> = ({
  selectedIds = [],
  onComplete,
}) => {
  const { data: rules } = useRules();
  const { data: differences } = useDifferences({ pageSize: 1000 });
  const runRuleMutation = useRunRule();
  const batchMarkMutation = useBatchMarkResolved();
  const { showNotification } = useUIStore();
  
  const [previewRule, setPreviewRule] = useState<ProcessingRule | null>(null);
  const [previewData, setPreviewData] = useState<{
    affectedCount: number;
    affectedIds: Id[];
    totalAmount: number;
  } | null>(null);

  const handlePreview = useCallback((rule: ProcessingRule) => {
    if (!differences) return;
    
    const preview = getRuleApplicationPreview(rule, differences.data);
    setPreviewRule(rule);
    setPreviewData(preview);
  }, [differences]);

  const handleRunRule = useCallback(async (rule: ProcessingRule, dryRun: boolean) => {
    try {
      const result = await runRuleMutation.mutateAsync({
        id: rule.id,
        dryRun,
      });
      
      if (dryRun) {
        showNotification({
          type: 'info',
          title: '试运行结果',
          message: `将影响 ${result.processed} 条差异，${result.failed} 条失败`,
        });
      } else {
        if (result.success) {
          showNotification({
            type: 'success',
            title: '规则执行成功',
            message: `成功处理 ${result.processed} 条差异`,
          });
          onComplete?.(result);
        } else {
          if (result.processed > 0) {
            showNotification({
              type: 'warning',
              title: '规则执行部分失败',
              message: `成功处理 ${result.processed} 条，失败 ${result.failed} 条`,
            });
            onComplete?.(result);
          } else {
            showNotification({
              type: 'error',
              title: '规则执行失败',
              message: `全部 ${result.failed} 条差异处理失败`,
            });
          }
        }
      }
    } catch (error) {
      showNotification({
        type: 'error',
        title: '规则执行失败',
        message: error instanceof Error ? error.message : '未知错误',
      });
    }
  }, [runRuleMutation, showNotification, onComplete]);

  const handleMarkResolved = useCallback(async (
    ids: Id[],
    resolutionType: ResolutionType,
    note?: string
  ) => {
    try {
      const result = await batchMarkMutation.mutateAsync({
        ids,
        resolutionType,
        note,
      });
      
      if (result.success) {
        showNotification({
          type: 'success',
          title: '操作成功',
          message: `成功处理 ${result.processed} 条差异`,
        });
        onComplete?.(result);
      } else {
        if (result.processed > 0) {
          showNotification({
            type: 'warning',
            title: '部分操作失败',
            message: `成功处理 ${result.processed} 条，失败 ${result.failed} 条`,
          });
          onComplete?.(result);
        } else {
          showNotification({
            type: 'error',
            title: '操作失败',
            message: `全部 ${result.failed} 条差异处理失败`,
          });
        }
      }
    } catch (error) {
      showNotification({
        type: 'error',
        title: '操作失败',
        message: error instanceof Error ? error.message : '未知错误',
      });
    }
  }, [batchMarkMutation, showNotification, onComplete]);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold mb-3">按规则批量处理</h3>
        {!rules || rules.length === 0 ? (
          <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg">
            <div className="text-4xl mb-2">📋</div>
            <p>暂无可用的处理规则</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {rules.map((rule) => (
              <RuleCard
                key={rule.id}
                rule={rule}
                onPreview={() => handlePreview(rule)}
                onRun={(dryRun) => handleRunRule(rule, dryRun)}
                isRunning={runRuleMutation.isPending}
              />
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="text-lg font-semibold mb-3">手动选择处理</h3>
        <ManualSelectionPanel
          selectedIds={selectedIds}
          onMarkResolved={handleMarkResolved}
          isProcessing={batchMarkMutation.isPending}
        />
      </div>

      {previewRule && previewData && (
        <PreviewModal
          rule={previewRule}
          affectedCount={previewData.affectedCount}
          affectedIds={previewData.affectedIds}
          totalAmount={previewData.totalAmount}
          onClose={() => {
            setPreviewRule(null);
            setPreviewData(null);
          }}
          onConfirm={() => {
            handleRunRule(previewRule, false);
            setPreviewRule(null);
            setPreviewData(null);
          }}
          isRunning={runRuleMutation.isPending}
        />
      )}
    </div>
  );
};
