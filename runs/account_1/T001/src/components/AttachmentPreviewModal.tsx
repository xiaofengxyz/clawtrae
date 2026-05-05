import React, { useEffect, useRef, useCallback } from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { Attachment } from '../types';

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const getFileIcon = (type: Attachment['type']): string => {
  switch (type) {
    case 'pdf':
      return '📄';
    case 'image':
      return '🖼️';
    case 'excel':
      return '📊';
    default:
      return '📁';
  }
};

const getPreviewContent = (attachment: Attachment): React.ReactNode => {
  if (attachment.type === 'image') {
    return (
      <img
        src={attachment.url}
        alt={attachment.name}
        className="max-w-full max-h-[60vh] object-contain"
      />
    );
  }

  if (attachment.type === 'pdf') {
    return (
      <iframe
        src={attachment.url}
        title={attachment.name}
        className="w-full h-[60vh] border-0"
      />
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-16 gap-4">
      <span className="text-6xl">{getFileIcon(attachment.type)}</span>
      <p className="text-gray-600">该文件类型无法预览</p>
      <a
        href={attachment.url}
        target="_blank"
        rel="noopener noreferrer"
        className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
      >
        下载查看
      </a>
    </div>
  );
};

const FOCUSABLE_SELECTOR = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function AttachmentPreviewModal() {
  const isOpen = useDashboardStore((s) => s.isPreviewModalOpen);
  const attachment = useDashboardStore((s) => s.previewAttachment);
  const setIsOpen = useDashboardStore((s) => s.setIsPreviewModalOpen);
  const setAttachment = useDashboardStore((s) => s.setPreviewAttachment);

  const modalRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    setAttachment(null);
  }, [setIsOpen, setAttachment]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusableElements = modalRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
        if (focusableElements.length === 0) return;

        const firstFocusable = focusableElements[0];
        const lastFocusable = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstFocusable) {
            e.preventDefault();
            lastFocusable.focus();
          }
        } else {
          if (document.activeElement === lastFocusable) {
            e.preventDefault();
            firstFocusable.focus();
          }
        }
      }
    },
    [handleClose]
  );

  useEffect(() => {
    if (!isOpen) {
      if (lastFocusedRef.current) {
        lastFocusedRef.current.focus();
        lastFocusedRef.current = null;
      }
      return;
    }

    lastFocusedRef.current = document.activeElement as HTMLElement | null;

    const timer = setTimeout(() => {
      if (closeButtonRef.current) {
        closeButtonRef.current.focus();
      }
    }, 0);

    const handleDocumentKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };

    document.addEventListener('keydown', handleDocumentKeyDown);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', handleDocumentKeyDown);
    };
  }, [isOpen, handleClose]);

  if (!isOpen || !attachment) return null;

  return (
    <div
      ref={modalRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      onKeyDown={handleKeyDown}
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col m-4"
        tabIndex={-1}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{getFileIcon(attachment.type)}</span>
            <div>
              <h3 id="preview-modal-title" className="font-semibold text-gray-900">
                {attachment.name}
              </h3>
              <p className="text-sm text-gray-500">
                {formatFileSize(attachment.size)} · {new Date(attachment.uploadedAt).toLocaleString('zh-CN')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={attachment.url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 rounded"
            >
              下载
            </a>
            <button
              ref={closeButtonRef}
              onClick={handleClose}
              className="p-2 hover:bg-gray-100 rounded text-gray-500 hover:text-gray-700"
              aria-label="关闭预览"
            >
              ✕
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-6">
          {getPreviewContent(attachment)}
        </div>
        <div className="px-6 py-3 border-t bg-gray-50 text-sm text-gray-500">
          上传者: {attachment.uploadedBy}
        </div>
      </div>
    </div>
  );
}
