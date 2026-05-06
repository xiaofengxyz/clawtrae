import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { ProcessingStatus, ProcessingRule, BatchOperationResult, BatchError } from '../types';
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

function formatBatchErrors(errors: BatchError[]): string {
  if (errors.length === 0) return '';
  if (errors.length <= 3) {
    return errors.map((e) => `${e.itemId}: ${e.error}`).join('; ');
  }
  const firstThree = errors.slice(0, 3).map((e) => `${e.itemId}: ${e.error}`).join('; ');
  return `${firstThree}... 还有 ${errors.length - 3} 条错误`;
}

function buildBatchErrorMessage(
  result: BatchOperationResult,
  operationName: string
): string {
  if (result.success) {
    return `成功 ${operationName} ${result.processed} 条记录`;
  }
  if (result.processed === 0) {
    const errorDetails = formatBatchErrors(result.errors);
    return `${operationName}失败: ${result.failed} 条记录全部出错。${errorDetails}`;
  }
  const errorDetails = formatBatchErrors(result.errors);
  return `${operationName}部分失败: ${result.processed} 条成功, ${result.failed} 条失败。${errorDetails}`;
}

export function BatchActions() {
  const {
    selectedItems,
    clearSelection,
    processingRules,
    fetchProcessingRules,
    isProcessingBatch,
    setIsProcessingBatch,
    batchResult,
    detailedBatchResult,
    startOptimisticUpdate,
    confirmOptimisticUpdate,
    rollbackOptimisticUpdate,
    applyPartialUpdate,
    applyBatchUpdate,
    addToast,
    isLoadingRules,
    rulesError,
  } = useDashboardStore();

  const [showRuleSelector, setShowRuleSelector] = useState(false);
  const [showStatusSelector, setShowStatusSelector] = useState(false);
  const [showErrorDetails, setShowErrorDetails] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const statusButtonRef = useRef<HTMLButtonElement>(null);
  const ruleButtonRef = useRef<HTMLButtonElement>(null);
  const statusSelectorRef = useRef<HTMLDivElement>(null);
  const ruleSelectorRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (processingRules.length === 0 && !isLoadingRules && !rulesError) {
      fetchProcessingRules();
    }
  }, [processingRules.length, isLoadingRules, rulesError, fetchProcessingRules]);

  const closeAllDropdowns = useCallback(() => {
    setShowStatusSelector(false);
    setShowRuleSelector(false);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const clickedOutsideStatus =
        statusSelectorRef.current &&
        !statusSelectorRef.current.contains(target) &&
        statusButtonRef.current &&
        !statusButtonRef.current.contains(target);
      
      const clickedOutsideRule =
        ruleSelectorRef.current &&
        !ruleSelectorRef.current.contains(target) &&
        ruleButtonRef.current &&
        !ruleButtonRef.current.contains(target);

      if (showStatusSelector && clickedOutsideStatus) {
        setShowStatusSelector(false);
      }
      if (showRuleSelector && clickedOutsideRule) {
        setShowRuleSelector(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showStatusSelector, showRuleSelector]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showStatusSelector || showRuleSelector) {
          closeAllDropdowns();
          event.preventDefault();
          event.stopPropagation();
        }
      }

      if (event.key === 'ArrowDown' && showStatusSelector && statusSelectorRef.current) {
        const buttons = statusSelectorRef.current.querySelectorAll('button');
        if (buttons.length > 0) {
          event.preventDefault();
          const activeElement = document.activeElement;
          let nextIndex = 0;
          buttons.forEach((btn, index) => {
            if (btn === activeElement) {
              nextIndex = (index + 1) % buttons.length;
            }
          });
          buttons[nextIndex]?.focus();
        }
      }

      if (event.key === 'ArrowUp' && showStatusSelector && statusSelectorRef.current) {
        const buttons = statusSelectorRef.current.querySelectorAll('button');
        if (buttons.length > 0) {
          event.preventDefault();
          const activeElement = document.activeElement;
          let nextIndex = buttons.length - 1;
          buttons.forEach((btn, index) => {
            if (btn === activeElement) {
              nextIndex = index === 0 ? buttons.length - 1 : index - 1;
            }
          });
          buttons[nextIndex]?.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showStatusSelector, showRuleSelector, closeAllDropdowns]);

  const hasSelection = selectedItems.length > 0;

  const handleMarkStatus = async (status: ProcessingStatus) => {
    setShowStatusSelector(false);
    setIsProcessingBatch(true);
    setShowErrorDetails(false);

    startOptimisticUpdate(selectedItems, status);

    try {
      const result = await differenceApi.batchUpdateStatus(selectedItems, status);
      
      if (result.success) {
        confirmOptimisticUpdate(result);
        addToast({
          type: 'success',
          message: `成功处理 ${result.processed} 条记录`,
        });
      } else if (result.processed > 0) {
        applyPartialUpdate(result, status);
        addToast({
          type: 'warning',
          message: buildBatchErrorMessage(result, '状态更新'),
          duration: 8000,
        });
      } else {
        rollbackOptimisticUpdate();
        addToast({
          type: 'error',
          message: buildBatchErrorMessage(result, '状态更新'),
          duration: 8000,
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
      rollbackOptimisticUpdate();
      addToast({
        type: 'error',
        message: buildBatchErrorMessage(errorResult, '状态更新'),
        duration: 8000,
      });
    } finally {
      setIsProcessingBatch(false);
    }
  };

  const handleApplyRule = async (rule: ProcessingRule) => {
    setShowRuleSelector(false);
    setIsProcessingBatch(true);
    setShowErrorDetails(false);

    if (rule.action.targetStatus) {
      startOptimisticUpdate(selectedItems, rule.action.targetStatus);
    }

    try {
      const result = await differenceApi.processByRule(rule.id, selectedItems);
      
      if (rule.action.targetStatus) {
        if (result.success) {
          confirmOptimisticUpdate(result);
        } else if (result.processed > 0) {
          applyPartialUpdate(result, rule.action.targetStatus);
        } else {
          rollbackOptimisticUpdate();
        }
      } else {
        applyBatchUpdate(selectedItems, 'resolved', result);
      }
      
      if (result.success) {
        addToast({
          type: 'success',
          message: `规则 "${rule.name}" 执行成功，处理 ${result.processed} 条记录`,
        });
      } else {
        addToast({
          type: result.processed > 0 ? 'warning' : 'error',
          message: buildBatchErrorMessage(result, `规则"${rule.name}"执行`),
          duration: 8000,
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
      if (rule.action.targetStatus) {
        rollbackOptimisticUpdate();
      }
      addToast({
        type: 'error',
        message: buildBatchErrorMessage(errorResult, `规则"${rule.name}"执行`),
        duration: 8000,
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

  const handleStatusButtonClick = () => {
    setShowStatusSelector(!showStatusSelector);
    if (showRuleSelector) {
      setShowRuleSelector(false);
    }
    if (!showStatusSelector) {
      setTimeout(() => {
        const firstButton = statusSelectorRef.current?.querySelector('button');
        firstButton?.focus();
      }, 0);
    }
  };

  const handleRuleButtonClick = () => {
    setShowRuleSelector(!showRuleSelector);
    if (showStatusSelector) {
      setShowStatusSelector(false);
    }
  };

  if (!hasSelection) {
    return null;
  }

  return (
    <div
      ref={containerRef}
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
            ref={statusButtonRef}
            onClick={handleStatusButtonClick}
            disabled={isProcessingBatch}
            aria-haspopup="true"
            aria-expanded={showStatusSelector}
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
              ref={statusSelectorRef}
              role="listbox"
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
              {(['resolved', 'ignored', 'processing', 'pending'] as ProcessingStatus[]).map((status, index) => (
                <button
                  key={status}
                  role="option"
                  aria-selected={false}
                  tabIndex={0}
                  onClick={() => handleMarkStatus(status)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleMarkStatus(status);
                    }
                  }}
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
            ref={ruleButtonRef}
            onClick={handleRuleButtonClick}
            disabled={isProcessingBatch || processingRules.length === 0}
            aria-haspopup="true"
            aria-expanded={showRuleSelector}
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
              ref={ruleSelectorRef}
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
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleApplyRule(rule);
                      }
                    }}
                    tabIndex={0}
                    role="button"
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
                          onKeyDown={(e) => e.stopPropagation()}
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
            aria-busy="true"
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
          
          {!batchResult.success && detailedBatchResult && detailedBatchResult.failedItems.length > 0 && (
            <div style={{ marginTop: '0.25rem' }}>
              <button
                onClick={() => setShowErrorDetails(!showErrorDetails)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#991b1b',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                }}
              >
                {showErrorDetails ? '隐藏详情' : '查看详情'}
              </button>
              {showErrorDetails && (
                <div
                  style={{
                    marginTop: '0.5rem',
                    padding: '0.5rem',
                    backgroundColor: 'rgba(255, 255, 255, 0.5)',
                    borderRadius: '0.25rem',
                    textAlign: 'left',
                    maxHeight: '150px',
                    overflowY: 'auto',
                  }}
                >
                  {detailedBatchResult.failedItems.map((error, index) => (
                    <div
                      key={index}
                      style={{
                        padding: '0.25rem 0',
                        borderBottom: index < detailedBatchResult.failedItems.length - 1 ? '1px solid rgba(153, 27, 27, 0.2)' : 'none',
                      }}
                    >
                      <strong>{error.itemId}:</strong> {error.error}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
