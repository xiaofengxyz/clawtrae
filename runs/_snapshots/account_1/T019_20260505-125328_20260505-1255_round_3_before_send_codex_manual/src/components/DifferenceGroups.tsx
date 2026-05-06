import React, { useState } from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { GroupType, ProcessingStatus, DifferenceItem, Attachment } from '../types';
import { EmptyState } from './EmptyState';

interface DifferenceGroupsProps {
  onViewAttachment?: (attachment: Attachment) => void;
}

const groupTypeLabels: Record<GroupType, string> = {
  differenceType: '按差异类型',
  accountType: '按账户类型',
  status: '按处理状态',
  date: '按交易日期',
};

const statusColorMap: Record<ProcessingStatus, string> = {
  pending: '#f59e0b',
  processing: '#3b82f6',
  resolved: '#10b981',
  ignored: '#6b7280',
};

const statusLabelMap: Record<ProcessingStatus, string> = {
  pending: '待处理',
  processing: '处理中',
  resolved: '已解决',
  ignored: '已忽略',
};

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
  }).format(amount);
};

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
};

const getFileIcon = (name: string): string => {
  const ext = name.split('.').pop()?.toLowerCase();
  const icons: Record<string, string> = {
    pdf: '📄',
    jpg: '🖼️',
    jpeg: '🖼️',
    png: '🖼️',
    gif: '🖼️',
    doc: '📝',
    docx: '📝',
    xls: '📊',
    xlsx: '📊',
  };
  return icons[ext || ''] || '📎';
};

export function DifferenceGroups({ onViewAttachment }: DifferenceGroupsProps) {
  const {
    groupedDifferences,
    currentGroupType,
    setCurrentGroupType,
    selectedItems,
    toggleItemSelection,
    selectAllItems,
    isLoadingDifferences,
    differenceError,
    openAttachmentPreview,
  } = useDashboardStore();

  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const toggleGroup = (groupKey: string) => {
    setExpandedGroups((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(groupKey)) {
        newSet.delete(groupKey);
      } else {
        newSet.add(groupKey);
      }
      return newSet;
    });
  };

  const getGroupItems = (): string[] => {
    const items: string[] = [];
    groupedDifferences.forEach((group) => {
      group.items.forEach((item) => items.push(item.id));
    });
    return items;
  };

  const areAllSelected = (): boolean => {
    const allItems = getGroupItems();
    return allItems.length > 0 && allItems.every((id) => selectedItems.includes(id));
  };

  const handleSelectAll = () => {
    if (areAllSelected()) {
      selectAllItems([]);
    } else {
      selectAllItems(getGroupItems());
    }
  };

  const handleAttachmentClick = (attachment: Attachment, e: React.MouseEvent) => {
    e.stopPropagation();
    if (onViewAttachment) {
      onViewAttachment(attachment);
    } else {
      openAttachmentPreview(attachment);
    }
  };

  const handleViewDetail = (item: DifferenceItem) => {
    useDashboardStore.getState().setSelected(item.id);
  };

  if (isLoadingDifferences) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <div>加载中...</div>
      </div>
    );
  }

  if (differenceError) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: '#ef4444' }}>
        <div>加载失败: {differenceError}</div>
      </div>
    );
  }

  if (groupedDifferences.length === 0) {
    return <EmptyState />;
  }

  return (
    <div style={{ width: '100%' }}>
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        marginBottom: '1rem',
        flexWrap: 'wrap',
        gap: '0.5rem'
      }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {(Object.keys(groupTypeLabels) as GroupType[]).map((type) => (
            <button
              key={type}
              onClick={() => setCurrentGroupType(type)}
              style={{
                padding: '0.5rem 1rem',
                border: '1px solid #e5e7eb',
                borderRadius: '0.375rem',
                backgroundColor: currentGroupType === type ? '#3b82f6' : 'white',
                color: currentGroupType === type ? 'white' : '#374151',
                cursor: 'pointer',
                fontSize: '0.875rem',
                transition: 'all 0.2s',
              }}
            >
              {groupTypeLabels[type]}
            </button>
          ))}
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={areAllSelected()}
              onChange={handleSelectAll}
              style={{ cursor: 'pointer' }}
            />
            <span style={{ fontSize: '0.875rem', color: '#6b7280' }}>全选</span>
          </label>
          {selectedItems.length > 0 && (
            <span style={{ 
              fontSize: '0.875rem', 
              color: '#3b82f6',
              backgroundColor: '#dbeafe',
              padding: '0.25rem 0.5rem',
              borderRadius: '0.25rem'
            }}>
              已选 {selectedItems.length} 项
            </span>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {groupedDifferences.map((group) => {
          const isExpanded = expandedGroups.has(group.groupKey);
          const selectedInGroup = group.items.filter((item) => selectedItems.includes(item.id)).length;
          
          return (
            <div
              key={group.groupKey}
              style={{
                border: '1px solid #e5e7eb',
                borderRadius: '0.5rem',
                overflow: 'hidden',
              }}
            >
              <div
                onClick={() => toggleGroup(group.groupKey)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '1rem',
                  backgroundColor: '#f9fafb',
                  cursor: 'pointer',
                  transition: 'background-color 0.2s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <span style={{ fontSize: '1rem', fontWeight: 600, color: '#1f2937' }}>
                    {group.groupName}
                  </span>
                  <span style={{ 
                    fontSize: '0.875rem', 
                    color: '#6b7280',
                    backgroundColor: '#e5e7eb',
                    padding: '0.125rem 0.5rem',
                    borderRadius: '0.25rem'
                  }}>
                    {group.count} 条记录
                  </span>
                  {selectedInGroup > 0 && (
                    <span style={{ 
                      fontSize: '0.875rem', 
                      color: '#3b82f6',
                      backgroundColor: '#dbeafe',
                      padding: '0.125rem 0.5rem',
                      borderRadius: '0.25rem'
                    }}>
                      已选 {selectedInGroup} 条
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <span style={{ 
                    fontSize: '0.875rem', 
                    fontWeight: 600,
                    color: group.totalAmount >= 0 ? '#10b981' : '#ef4444'
                  }}>
                    {formatCurrency(group.totalAmount)}
                  </span>
                  <span style={{ 
                    fontSize: '0.75rem', 
                    color: '#9ca3af',
                    transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s'
                  }}>
                    ▼
                  </span>
                </div>
              </div>

              {isExpanded && (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ 
                    width: '100%', 
                    borderCollapse: 'collapse',
                    minWidth: '800px'
                  }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f3f4f6' }}>
                        <th style={{ 
                          padding: '0.75rem 1rem', 
                          textAlign: 'left',
                          borderBottom: '1px solid #e5e7eb',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#6b7280',
                          textTransform: 'uppercase',
                          width: '40px'
                        }}>
                          选择
                        </th>
                        <th style={{ 
                          padding: '0.75rem 1rem', 
                          textAlign: 'left',
                          borderBottom: '1px solid #e5e7eb',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#6b7280',
                          textTransform: 'uppercase'
                        }}>
                          交易ID
                        </th>
                        <th style={{ 
                          padding: '0.75rem 1rem', 
                          textAlign: 'left',
                          borderBottom: '1px solid #e5e7eb',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#6b7280',
                          textTransform: 'uppercase'
                        }}>
                          描述
                        </th>
                        <th style={{ 
                          padding: '0.75rem 1rem', 
                          textAlign: 'right',
                          borderBottom: '1px solid #e5e7eb',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#6b7280',
                          textTransform: 'uppercase'
                        }}>
                          金额
                        </th>
                        <th style={{ 
                          padding: '0.75rem 1rem', 
                          textAlign: 'center',
                          borderBottom: '1px solid #e5e7eb',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#6b7280',
                          textTransform: 'uppercase'
                        }}>
                          状态
                        </th>
                        <th style={{ 
                          padding: '0.75rem 1rem', 
                          textAlign: 'center',
                          borderBottom: '1px solid #e5e7eb',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#6b7280',
                          textTransform: 'uppercase'
                        }}>
                          附件
                        </th>
                        <th style={{ 
                          padding: '0.75rem 1rem', 
                          textAlign: 'center',
                          borderBottom: '1px solid #e5e7eb',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#6b7280',
                          textTransform: 'uppercase'
                        }}>
                          操作
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.items.map((item) => (
                        <tr
                          key={item.id}
                          style={{
                            backgroundColor: selectedItems.includes(item.id) ? '#eff6ff' : 'white',
                            transition: 'background-color 0.2s',
                          }}
                        >
                          <td style={{ 
                            padding: '0.75rem 1rem', 
                            borderBottom: '1px solid #e5e7eb',
                            textAlign: 'center'
                          }}>
                            <input
                              type="checkbox"
                              checked={selectedItems.includes(item.id)}
                              onChange={() => toggleItemSelection(item.id)}
                              style={{ cursor: 'pointer' }}
                            />
                          </td>
                          <td style={{ 
                            padding: '0.75rem 1rem', 
                            borderBottom: '1px solid #e5e7eb',
                            fontSize: '0.875rem',
                            color: '#374151',
                            fontFamily: 'monospace'
                          }}>
                            {item.transactionId}
                          </td>
                          <td style={{ 
                            padding: '0.75rem 1rem', 
                            borderBottom: '1px solid #e5e7eb',
                            fontSize: '0.875rem',
                            color: '#374151',
                            maxWidth: '250px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}>
                            {item.description}
                          </td>
                          <td style={{ 
                            padding: '0.75rem 1rem', 
                            borderBottom: '1px solid #e5e7eb',
                            fontSize: '0.875rem',
                            fontWeight: 600,
                            color: item.amount >= 0 ? '#10b981' : '#ef4444',
                            textAlign: 'right'
                          }}>
                            {formatCurrency(item.amount)}
                          </td>
                          <td style={{ 
                            padding: '0.75rem 1rem', 
                            borderBottom: '1px solid #e5e7eb',
                            textAlign: 'center'
                          }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '0.25rem 0.75rem',
                                borderRadius: '9999px',
                                fontSize: '0.75rem',
                                fontWeight: 500,
                                color: 'white',
                                backgroundColor: statusColorMap[item.status],
                              }}
                            >
                              {statusLabelMap[item.status]}
                            </span>
                          </td>
                          <td style={{ 
                            padding: '0.75rem 1rem', 
                            borderBottom: '1px solid #e5e7eb',
                            textAlign: 'center'
                          }}>
                            {item.attachments.length > 0 ? (
                              <div style={{ display: 'flex', gap: '0.25rem', justifyContent: 'center' }}>
                                {item.attachments.slice(0, 3).map((att) => (
                                  <button
                                    key={att.id}
                                    onClick={(e) => handleAttachmentClick(att, e)}
                                    title={`${att.name} (${formatFileSize(att.size)})`}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      cursor: 'pointer',
                                      fontSize: '1rem',
                                      padding: '0.25rem',
                                      borderRadius: '0.25rem',
                                      transition: 'background-color 0.2s',
                                    }}
                                  >
                                    {getFileIcon(att.name)}
                                  </button>
                                ))}
                                {item.attachments.length > 3 && (
                                  <span style={{ 
                                    fontSize: '0.75rem', 
                                    color: '#6b7280',
                                    display: 'flex',
                                    alignItems: 'center'
                                  }}>
                                    +{item.attachments.length - 3}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span style={{ fontSize: '0.75rem', color: '#9ca3af' }}>-</span>
                            )}
                          </td>
                          <td style={{ 
                            padding: '0.75rem 1rem', 
                            borderBottom: '1px solid #e5e7eb',
                            textAlign: 'center'
                          }}>
                            <button
                              onClick={() => handleViewDetail(item)}
                              style={{
                                padding: '0.375rem 0.75rem',
                                fontSize: '0.75rem',
                                color: '#3b82f6',
                                backgroundColor: 'transparent',
                                border: '1px solid #3b82f6',
                                borderRadius: '0.25rem',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                              }}
                            >
                              查看详情
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
