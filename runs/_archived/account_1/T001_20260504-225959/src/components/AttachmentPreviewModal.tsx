import React, { useEffect } from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { attachmentApiToUse } from '../api';
import { EmptyState } from './EmptyState';

export function AttachmentPreviewModal() {
  const {
    attachmentPreview,
    closeAttachmentPreview,
    setAttachmentPreviewUrl,
    setAttachmentPre    viewError,
    addNotification,
  } = useDashboardStore((state) => ({
    attachmentPreview: state.attachmentPreview,
    closeAttachmentPreview: state.closeAttachmentPreview,
    setAttachmentPreviewUrl: state.setAttachmentPreviewUrl,
    setAttachmentPreviewError: state.setAttachmentPreviewError,
    addNotification: state.addNotification,
  }));

  const { isOpen, attachment, previewUrl, loading, error } = attachmentPreview;

  useEffect(() => {
    if (isOpen && attachment && !previewUrl && loading) {
      const fetchPreview = async () => {
        try {
          const preview = await attachmentApiToUse.getAttachmentPreview(attachment.id);
          setAttachmentPreviewUrl(preview.url);
        } catch (err) {
          const message = err instanceof Error ? err.message : '获取预览失败';
          setAttachmentPreviewError(message);
          addNotification({
            type: 'error',
            message: `无法预览附件: ${message}`,
          });
        }
      };

      fetchPreview();
    }
  }, [isOpen, attachment, previewUrl, loading, setAttachmentPreviewUrl, setAttachmentPreviewError, addNotification]);

  if (!isOpen) {
    return null;
  }

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      closeAttachmentPreview();
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="attachment-preview-title"
    >
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex-1 min-w-0">
            <h2 id="attachment-preview-title" className="text-lg font-semibold truncate">
              {attachment?.name || '附件预览'}
            </h2>
            {attachment && (
              <p className="text-sm text-gray-500">
                {formatFileSize(attachment.size)} · {attachment.type}
              </p>
            )}
          </div>
          <button
            onClick={closeAttachmentPreview}
            className="flex-shrink-0 p-2 hover:bg-gray-100 rounded-lg transition-colors"
            aria-label="关闭"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4">
          {loading && (
            <div className="flex flex-col items-center justify-center h-64 gap-4">
              <div className="animate-spin w-8 h-8 border-4 border-gray-200 border-blue-500 rounded-full" />
              <p className="text-gray-500">正在加载预览...</p>
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center justify-center h-64 gap-4">
              <div className="text-red-500 text-4xl">⚠</div>
              <p className="text-red-600 font-medium">{error}</p>
              <EmptyState />
            </div>
          )}

          {!loading && !error && previewUrl && (
            <div className="w-full h-full min-h-[400px]">
              {attachment?.type.startsWith('image/') ? (
                <img
                  src={previewUrl}
                  alt={attachment?.name || '附件预览'}
                  className="max-w-full max-h-full object-contain mx-auto"
                />
              ) : attachment?.type === 'application/pdf' ? (
                <iframe
                  src={previewUrl}
                  title={attachment?.name || 'PDF预览'}
                  className="w-full h-[600px] border rounded"
                />
              ) : (
                <div className="flex flex-col items-center justify-center h-64 gap-4">
                  <div className="text-gray-400 text-4xl">📄</div>
                  <p className="text-gray-600">该类型文件暂不支持在线预览</p>
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-500 hover:underline"
                  >
                    点击下载查看
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 p-4 border-t">
          {attachment && (
            <a
              href={attachment.url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            >
              下载
            </a>
          )}
          <button
            onClick={closeAttachmentPreview}
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
