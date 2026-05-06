import React, { useState } from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { ProcessingStatus, ProcessingRule, BatchOperationResult } from '../types';
import { differenceApi, ruleApi } from '../api/client';

const statusLabelMap: Record<ProcessingStatus, string> = {
  pending: '待处理',
  processing: '处理中',
  resolved: '已解决',
  ignored: '已忽略',
};

const statusColorMap: Record<ProcessingStatus, string> = {
  pending: '#f59e0b',
  processing: '#3b82f6',
  resolved: '#10b981',
  ignored: '#6b7280',
};

export function BatchActions() {
  const {
    selectedItems,
    clearSelection,
    processingRules,
    fetchProcessingRules,
    isProcessingBatch,
    setIsProcessingBatch,
    batchResult,
    setBatchResult,
    applyBatchUpdate,
    addToast,
    isLoadingRules,
    rulesError,
  } = useDashboardStore();

  const [showRuleSelector, setShowRuleSelector] = useState(false);
  const [showStatusSelector, setShowStatusSelector] = useState(false);

  React.useEffect(() => {
    if (processingRules.length === 0 && !isLoadingRules && !rulesError) {
      fetchProcessingRules();
    }
  }, [processingRules.length, isLoadingRules, rulesError, fetchProcessingRules]);

  const hasSelection = selectedItems.length > 0;

  const handleMarkStatus = async (status: ProcessingStatus) => {
    setShowStatusSelector(false);
    setIsProcessingBatch(true);
    setBatchResult(null);

    try {
      const result = await differenceApi.batchUpdateStatus(selectedItems, status);
      
      applyBatchUpdate(selectedItems, status, result);
      
      if (result.success) {
        addToast({
          type: 'success',
          message: `成功处理 ${result.processed} 条记录`,
        });
      } else {
        addToast({
          type: 'error',
          message: `处理失败: ${result.failed} 条记录出错`,
        });
      }
    } catch (error) {
      const errorResult: BatchOperationResult = {
        success: false,
        processed: 0,
        failed: selectedItems.length,
        errors: selectedItems.map((id) => ({
          itemId: id,
          error: error instanceof Error ? error.message : '操作失败',
        })),
      };
      setBatchResult(errorResult);
      addToast({
        type: 'error',
        message: error instanceof Error ? error.message : '批量操作失败',
      });
    } finally {
      setIsProcessingBatch(false);
    }
  };

  const handleApplyRule = async (rule: ProcessingRule) => {
    setShowRuleSelector(false);
    setIsProcessingBatch(true);
    setBatchResult(null);

    try {
      const result = await differenceApi.processByRule(rule.id, selectedItems);
      
      if (rule.action.targetStatus) {
        applyBatchUpdate(selectedItems, rule.action.targetStatus, result);
      } else {
        setBatchResult(result);
      }
      
      if (result.success) {
        addToast({
          type: 'success',
          message: `规则 "${rule.name}" 执行成功，处理 ${result.processed} 条记录`,
        });
      } else {
        addToast({
          type: 'error',
          message: `规则执行失败: ${result.failed} 条记录出错`,
        });
      }
    } catch (error) {
      const errorResult: BatchOperationResult = {
        success: false,
        processed: 0,
        failed: selectedItems.length,
        errors: selectedItems.map((id) => ({
          itemId: id,
          error: error instanceof Error ? error.message : '操作失败',
        })),
      };
      setBatchResult(errorResult);
      addToast({
        type: 'error',
        message: error instanceof Error ? error.message : '规则执行失败',
      });
    } finally {
      setIsProcessingBatch(false);
    }
  };

  const handleTestRule = async (rule: ProcessingRule, e: React.MouseEvent) => {
    e.stopPropagation();
    
    try {
      const result = await ruleApi.testRule(rule.id, selectedItems);
      addToast({
        type: 'info',
        message: `规则 "${rule.name}" 匹配 ${result.count} 条记录`,
      });
    } catch (error) {
      addToast({
        type: 'error',
        message: error instanceof Error ? error.message : '测试规则失败',
      });
    }
  };

  if (!hasSelection) {
    return null;
  }

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '1rem',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 900,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          padding: '0.75rem 1.25rem',
          backgroundColor: '#1f2937',
          color: 'white',
          borderRadius: '0.75rem',
          boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)',
          position: 'relative',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            paddingRight: '1rem',
            borderRight: '1px solid #4b5563',
          }}
        >
          <span
            style={{
              backgroundColor: '#3b82f6',
              color: 'white',
              padding: '0.25rem 0.5rem',
              borderRadius: '0.25rem',
              fontSize: '0.875rem',
              fontWeight: 600,
            }}
          >
            {selectedItems.length}
          </span>
          <span style={{ fontSize: '0.875rem', color: '#d1d5db' }}>
            项已选择
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', position: 'relative' }}>
          <button
            onClick={() => setShowStatusSelector(!showStatusSelector)}
            disabled={isProcessingBatch}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: '0.375rem',
              cursor: isProcessingBatch ? 'not-allowed' : 'pointer',
              fontSize: '0.875rem',
              fontWeight: 500,
              opacity: isProcessingBatch ? 0.7 : 1,
              transition: 'all 0.2s',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <span>🏷️</span>
            标记状态
            <span style={{ fontSize: '0.75rem' }}>▼</span>
          </button>

          {showStatusSelector && (
            <div
              style={{
                position: 'absolute',
                bottom: '100%',
                left: 0,
                marginBottom: '0.5rem',
                backgroundColor: 'white',
                borderRadius: '0.5rem',
                boxShadow: '0 10px 40px rgba(0, 0, 0, 0.2)',
                overflow: 'hidden',
                minWidth: '150px',
                zIndex: 100,
              }}
            >
              {(['resolved', 'ignored', 'processing', 'pending'] as ProcessingStatus[]).map((status) => (
                <button
                  key={status}
                  onClick={() => handleMarkStatus(status)}
                  style={{
                    width: '100%',
                    padding: '0.75rem 1rem',
                    backgroundColor: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.875rem',
                    color: '#374151',
                    textAlign: 'left',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    transition: 'background-color 0.2s',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-block',
                      width: '0.75rem',
                      height: '0.75rem',
                      borderRadius: '50%',
                      backgroundColor: statusColorMap[status],
                    }}
                  />
                  {statusLabelMap[status]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', position: 'relative' }}>
          <button
            onClick={() => setShowRuleSelector(!showRuleSelector)}
            disabled={isProcessingBatch || processingRules.length === 0}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: '#10b981',
              color: 'white',
              border: 'none',
              borderRadius: '0.375rem',
              cursor: isProcessingBatch || processingRules.length === 0 ? 'not-allowed' : 'pointer',
              fontSize: '0.875rem',
              fontWeight: 500,
              opacity: isProcessingBatch || processingRules.length === 0 ? 0.7 : 1,
              transition: 'all 0.2s',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <span>⚙️</span>
            按规则处理
            <span style={{ fontSize: '0.75rem' }}>▼</span>
          </button>

          {showRuleSelector && (
            <div
              style={{
                position: 'absolute',
                bottom: '100%',
                right: 0,
                marginBottom: '0.5rem',
                backgroundColor: 'white',
                borderRadius: '0.5rem',
                boxShadow: '0 10px 40px rgba(0, 0, 0, 0.2)',
                overflow: 'hidden',
                minWidth: '300px',
                maxWidth: '400px',
                zIndex: 100,
              }}
            >
              <div
                style={{
                  padding: '0.75rem 1rem',
                  backgroundColor: '#f9fafb',
                  borderBottom: '1px solid #e5e7eb',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: '#6b7280',
                  textTransform: 'uppercase',
                }}
              >
                可用处理规则
              </div>
              {processingRules.length === 0 ? (
                <div
                  style={{
                    padding: '1.5rem',
                    textAlign: 'center',
                    color: '#9ca3af',
                    fontSize: '0.875rem',
                  }}
                >
                  暂无可用规则
                </div>
              ) : (
                processingRules.map((rule) => (
                  <div
                    key={rule.id}
                    onClick={() => handleApplyRule(rule)}
                    style={{
                      padding: '0.75rem 1rem',
                      cursor: 'pointer',
                      borderBottom: '1px solid #f3f4f6',
                      transition: 'background-color 0.2s',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '0.25rem',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.875rem',
                          fontWeight: 500,
                          color: '#1f2937',
                        }}
                      >
                        {rule.name}
                      </span>
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <span
                          style={{
                            fontSize: '0.625rem',
                            padding: '0.125rem 0.375rem',
                            borderRadius: '0.25rem',
                            backgroundColor: rule.isActive ? '#d1fae5' : '#f3f4f6',
                            color: rule.isActive ? '#065f46' : '#6b7280',
                          }}
                        >
                          {rule.isActive ? '启用' : '禁用'}
                        </span>
                        <button
                          onClick={(e) => handleTestRule(rule, e)}
                          style={{
                            fontSize: '0.625rem',
                            padding: '0.125rem 0.375rem',
                            borderRadius: '0.25rem',
                            backgroundColor: '#dbeafe',
                            color: '#1e40af',
                            border: 'none',
                            cursor: 'pointer',
                          }}
                        >
                          测试
                        </button>
                      </div>
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.75rem',
                        color: '#6b7280',
                      }}
                    >
                      {rule.description}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <button
          onClick={clearSelection}
          disabled={isProcessingBatch}
          style={{
            padding: '0.5rem 0.75rem',
            backgroundColor: 'transparent',
            color: '#9ca3af',
            border: 'none',
            cursor: isProcessingBatch ? 'not-allowed' : 'pointer',
            fontSize: '0.875rem',
            transition: 'color 0.2s',
          }}
        >
          ✕ 取消
        </button>

        {isProcessingBatch && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(31, 41, 55, 0.8)',
              borderRadius: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
            }}
          >
            <span style={{ animation: 'spin 1s linear infinite' }}>⏳</span>
            <span>处理中...</span>
          </div>
        )}
      </div>

      {batchResult && (
        <div
          style={{
            marginTop: '0.5rem',
            padding: '0.5rem 1rem',
            backgroundColor: batchResult.success ? '#d1fae5' : '#fee2e2',
            color: batchResult.success ? '#065f46' : '#991b1b',
            borderRadius: '0.375rem',
            fontSize: '0.75rem',
            textAlign: 'center',
          }}
        >
          {batchResult.success
            ? `成功处理 ${batchResult.processed} 条记录`
            : `处理完成: ${batchResult.processed} 条成功, ${batchResult.failed} 条失败`}
        </div>
      )}
    </div>
  );
}
