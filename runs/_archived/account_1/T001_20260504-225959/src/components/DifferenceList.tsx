import React, { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  differenceApiToUse,
  attachmentApiToUse,
  type Difference,
  type ProcessingStatus,
  type Attachment,
} from '../api';
import { useDashboardStore, statusLabels } from '../state/useDashboardStore';
import { EmptyState } from './EmptyState';

const typeLabels: Record<string, string> = {
  amount: '金额差异',
  date: '日期差异',
  status: '状态差异',
  other: '其他差异',
};

const statusColors: Record<ProcessingStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  processed: 'bg-green-100 text-green-800',
  ignored: 'bg-gray-100 text-gray-800',
  reviewed: 'bg-blue-100 text-blue-800',
};

interface DifferenceItemProps {
  difference: Difference;
  onViewAttachment: (attachment: Attachment) => void;
}

function DifferenceItem({ difference, onViewAttachment }: DifferenceItemProps) {
  const queryClient = useQueryClient();
  const { addNotification } = useDashboardStore((state) => ({
    addNotification: state.addNotification,
  }));

  const { data: attachments, isLoading: loadingAttachments } = useQuery({
    queryKey: ['attachments', 'difference', difference.id],
    queryFn: () => attachmentApiToUse.getAttachments('difference', difference.id),
    enabled: false,
  });

  const [showAttachments, setShowAttachments] = React.useState(false);
  const [showStatusMenu, setShowStatusMenu] = React.useState(false);
  const [notes, setNotes] = React.useState(difference.notes || '');

  const updateStatusMutation = useMutation({
    mutationFn: ({ status, notes }: { status: ProcessingStatus; notes?: string }) =>
      differenceApiToUse.updateStatus(difference.id, status, notes),
    onSuccess: () => {
      addNotification({
        type: 'success',
        message: '状态更新成功',
      });
      queryClient.invalidateQueries({ queryKey: ['differences'] });
      setShowStatusMenu(false);
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : '状态更新失败';
      addNotification({
        type: 'error',
        message: `状态更新失败: ${message}`,
      });
    },
  });

  const handleStatusChange = (status: ProcessingStatus) => {
    updateStatusMutation.mutate({ status, notes: notes || undefined });
  };

  const handleViewAttachments = () => {
    if (!showAttachments) {
      queryClient.prefetchQuery({
        queryKey: ['attachments', 'difference', difference.id],
        queryFn: () => attachmentApiToUse.getAttachments('difference', difference.id),
      });
    }
    setShowAttachments(!showAttachments);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatAmount = (amount: number) => {
    return new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency: 'CNY',
    }).format(amount);
  };

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusColors[difference.status]}`}
            >
              {statusLabels[difference.status]}
            </span>
            <span className="text-xs text-gray-500">
              {typeLabels[difference.type] || difference.type}
            </span>
          </div>
          
          <h3 className="text-sm font-medium text-gray-900 mb-1">
            {difference.description}
          </h3>
          
          <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500">
            <span>
              差异金额: <span className="font-medium text-red-600">{formatAmount(difference.amount)}</span>
            </span>
            <span>
              期望: {formatAmount(difference.expectedAmount)}
            </span>
            <span>
              实际: {formatAmount(difference.actualAmount)}
            </span>
            <span className="text-xs">
              更新于: {formatDate(difference.updatedAt)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={handleViewAttachments}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          >
            📎 附件
            {difference.attachments && difference.attachments.length > 0 && (
              <span className="inline-flex items-center justify-center w-5 h-5 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
                {difference.attachments.length}
              </span>
            )}
          </button>

          <div className="relative">
            <button
              onClick={() => setShowStatusMenu(!showStatusMenu)}
              disabled={updateStatusMutation.isPending}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-sm bg-white border border-gray-300 hover:bg-gray-50 rounded-lg transition-colors disabled:opacity-50"
            >
              更改状态
              <span className={`transition-transform ${showStatusMenu ? 'rotate-180' : ''}`}>
                ▼
              </span>
            </button>

            {showStatusMenu && (
              <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-10">
                <div className="p-3 border-b">
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    备注（可选）
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="输入备注..."
                    className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                    rows={2}
                  />
                </div>
                <div className="py-1">
                  {(['pending', 'processed', 'ignored', 'reviewed'] as ProcessingStatus[]).map(
                    (status) => (
                      <button
                        key={status}
                        onClick={() => handleStatusChange(status)}
                        disabled={difference.status === status || updateStatusMutation.isPending}
                        className={`w-full text-left px-3 py-2 text-sm hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                          difference.status === status ? 'bg-blue-50 text-blue-700' : ''
                        }`}
                      >
                        <span
                          className={`inline-block w-2 h-2 rounded-full mr-2 ${
                            status === 'pending'
                              ? 'bg-yellow-500'
                              : status === 'processed'
                              ? 'bg-green-500'
                              : status === 'ignored'
                              ? 'bg-gray-500'
                              : 'bg-blue-500'
                          }`}
                        />
                        {statusLabels[status]}
                        {difference.status === status && ' ✓'}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {showAttachments && (
        <div className="mt-4 pt-4 border-t border-gray-100">
          <h4 className="text-sm font-medium text-gray-700 mb-3">凭证附件</h4>
          {loadingAttachments ? (
            <div className="flex items-center gap-2 text-gray-500 text-sm">
              <div className="animate-spin w-4 h-4 border-2 border-gray-200 border-blue-500 rounded-full" />
              <span>加载中...</span>
            </div>
          ) : !attachments || attachments.length === 0 ? (
            <p className="text-sm text-gray-500">暂无附件</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {attachments.map((attachment) => (
                <button
                  key={attachment.id}
                  onClick={() => onViewAttachment(attachment)}
                  className="flex items-center gap-2 p-3 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors text-left"
                >
                  <span className="text-2xl">
                    {attachment.type.startsWith('image/')
                      ? '🖼️'
                      : attachment.type === 'application/pdf'
                      ? '📄'
                      : attachment.type.includes('word') ||
                        attachment.type.includes('document')
                      ? '📝'
                      : attachment.type.includes('excel') ||
                        attachment.type.includes('spreadsheet')
                      ? '📊'
                      : '📎'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-700 truncate">
                      {attachment.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {attachment.size < 1024
                        ? `${attachment.size} B`
                        : attachment.size < 1024 * 1024
                        ? `${(attachment.size / 1024).toFixed(1)} KB`
                        : `${(attachment.size / (1024 * 1024)).toFixed(1)} MB`}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface DifferenceListProps {
  differences?: Difference[];
  loading?: boolean;
  error?: string | null;
}

export function DifferenceList({ differences, loading, error }: DifferenceListProps) {
  const { openAttachmentPreview, addNotification } = useDashboardStore((state) => ({
    openAttachmentPreview: state.openAttachmentPreview,
    addNotification: state.addNotification,
  }));

  const handleViewAttachment = (attachment: Attachment) => {
    if (!['image/', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument'].some(
      (type) => attachment.type.startsWith(type)
    )) {
      addNotification({
        type: 'warning',
        message: '该类型文件暂不支持预览，请下载查看',
      });
      window.open(attachment.url, '_blank');
      return;
    }
    openAttachmentPreview(attachment);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-gray-200 rounded-lg p-4 animate-pulse">
            <div className="flex items-center gap-2 mb-3">
              <div className="h-5 w-20 bg-gray-200 rounded" />
              <div className="h-4 w-16 bg-gray-200 rounded" />
            </div>
            <div className="h-5 w-3/4 bg-gray-200 rounded mb-3" />
            <div className="flex gap-4">
              <div className="h-4 w-24 bg-gray-200 rounded" />
              <div className="h-4 w-24 bg-gray-200 rounded" />
              <div className="h-4 w-24 bg-gray-200 rounded" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
        <div className="text-red-500 text-4xl mb-2">⚠</div>
        <h3 className="text-sm font-medium text-red-800 mb-1">加载失败</h3>
        <p className="text-sm text-red-600">{error}</p>
      </div>
    );
  }

  if (!differences || differences.length === 0) {
    return (
      <div className="text-center py-12">
        <EmptyState />
        <p className="mt-4 text-gray-500">暂无对账差异记录</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {differences.map((difference) => (
        <DifferenceItem
          key={difference.id}
          difference={difference}
          onViewAttachment={handleViewAttachment}
        />
      ))}
    </div>
  );
}
