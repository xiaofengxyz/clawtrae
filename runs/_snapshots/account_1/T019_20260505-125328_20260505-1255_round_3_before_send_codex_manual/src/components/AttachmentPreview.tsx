import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { Attachment, AttachmentType } from '../types';
import { attachmentApi } from '../api/client';

interface AttachmentPreviewProps {
  attachment?: Attachment;
  onClose?: () => void;
}

const attachmentTypeLabels: Record<AttachmentType, string> = {
  invoice: '发票',
  receipt: '收据',
  contract: '合同',
  other: '其他',
};

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
};

const formatDate = (dateString: string): string => {
  return new Date(dateString).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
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
    ppt: '📽️',
    pptx: '📽️',
    txt: '📃',
  };
  return icons[ext || ''] || '📎';
};

const isImageFile = (name: string): boolean => {
  const ext = name.split('.').pop()?.toLowerCase();
  return ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext || '');
};

const isPdfFile = (name: string): boolean => {
  const ext = name.split('.').pop()?.toLowerCase();
  return ext === 'pdf';
};

export function AttachmentPreview({ attachment, onClose }: AttachmentPreviewProps) {
  const {
    selectedAttachment,
    isPreviewOpen,
    closeAttachmentPreview,
    isLoadingAttachment,
    setIsLoadingAttachment,
    attachmentError,
    setAttachmentError,
    addToast,
  } = useDashboardStore();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const previousActiveElementRef = useRef<Element | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const activeAttachment = attachment || selectedAttachment;
  const activeIsOpen = isPreviewOpen || !!attachment;

  const handleClose = useCallback(() => {
    setPreviewUrl(null);
    setAttachmentError(null);
    if (onClose) {
      onClose();
    } else {
      closeAttachmentPreview();
    }
  }, [onClose, closeAttachmentPreview, setAttachmentError]);

  useEffect(() => {
    if (!activeIsOpen) {
      return;
    }

    previousActiveElementRef.current = document.activeElement;

    const focusFirstFocusable = () => {
      if (closeButtonRef.current) {
        closeButtonRef.current.focus();
      }
    };

    setTimeout(focusFirstFocusable, 0);

    return () => {
      if (previousActiveElementRef.current && 'focus' in previousActiveElementRef.current) {
        (previousActiveElementRef.current as HTMLElement).focus();
      }
    };
  }, [activeIsOpen]);

  useEffect(() => {
    if (!activeIsOpen) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusableElements = modalRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );

        if (focusableElements.length === 0) {
          e.preventDefault();
          return;
        }

        const firstElement = focusableElements[0] as HTMLElement;
        const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

        if (e.shiftKey && document.activeElement === firstElement) {
          e.preventDefault();
          lastElement.focus();
        } else if (!e.shiftKey && document.activeElement === lastElement) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeIsOpen, handleClose]);

  useEffect(() => {
    if (!activeAttachment || !activeIsOpen) {
      setPreviewUrl(null);
      return;
    }

    const loadPreview = async () => {
      setIsLoadingAttachment(true);
      setAttachmentError(null);

      try {
        const url = await attachmentApi.getAttachmentUrl(activeAttachment.id);
        setPreviewUrl(url);
      } catch (error) {
        setAttachmentError(error instanceof Error ? error.message : '加载附件失败');
        addToast({
          type: 'error',
          message: '加载附件预览失败',
        });
      } finally {
        setIsLoadingAttachment(false);
      }
    };

    if (isImageFile(activeAttachment.name) || isPdfFile(activeAttachment.name)) {
      loadPreview();
    }
  }, [activeAttachment, activeIsOpen, setIsLoadingAttachment, setAttachmentError, addToast]);

  const handleDownload = async () => {
    if (!activeAttachment) return;

    setIsDownloading(true);
    try {
      const blob = await attachmentApi.downloadAttachment(activeAttachment.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = activeAttachment.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      addToast({
        type: 'success',
        message: '附件下载成功',
      });
    } catch (error) {
      addToast({
        type: 'error',
        message: error instanceof Error ? error.message : '下载失败',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  if (!activeAttachment || !activeIsOpen) {
    return null;
  }

  const canPreview = isImageFile(activeAttachment.name) || isPdfFile(activeAttachment.name);

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '1rem',
      }}
      onClick={handleClose}
    >
      <div
        ref={modalRef}
        style={{
          backgroundColor: 'white',
          borderRadius: '0.75rem',
          maxWidth: '90vw',
          maxHeight: '90vh',
          width: '800px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '1rem 1.5rem',
            borderBottom: '1px solid #e5e7eb',
            backgroundColor: '#f9fafb',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span style={{ fontSize: '1.5rem' }}>{getFileIcon(activeAttachment.name)}</span>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: '#1f2937' }}>
                {activeAttachment.name}
              </h3>
              <p style={{ margin: '0.125rem 0 0 0', fontSize: '0.75rem', color: '#6b7280' }}>
                {attachmentTypeLabels[activeAttachment.type]} · {formatFileSize(activeAttachment.size)}
              </p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            onClick={handleClose}
            style={{
              padding: '0.5rem',
              backgroundColor: 'transparent',
              border: 'none',
              cursor: 'pointer',
              fontSize: '1.25rem',
              color: '#6b7280',
              borderRadius: '0.375rem',
              transition: 'all 0.2s',
            }}
            title="关闭"
          >
            ✕
          </button>
        </div>

        <div
          style={{
            flex: 1,
            overflow: 'auto',
            display: 'flex',
            flexDirection: 'column',
            minHeight: '200px',
          }}
        >
          {isLoadingAttachment ? (
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '3rem',
                color: '#6b7280',
              }}
            >
              <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>⏳</div>
              <div>加载中...</div>
            </div>
          ) : attachmentError ? (
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '3rem',
                color: '#ef4444',
              }}
            >
              <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>⚠️</div>
              <div style={{ marginBottom: '0.5rem' }}>加载失败</div>
              <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>{attachmentError}</div>
            </div>
          ) : canPreview && previewUrl ? (
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
                backgroundColor: '#f3f4f6',
                minHeight: '300px',
              }}
            >
              {isImageFile(activeAttachment.name) ? (
                <img
                  src={previewUrl}
                  alt={activeAttachment.name}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '100%',
                    objectFit: 'contain',
                    borderRadius: '0.5rem',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                  }}
                />
              ) : isPdfFile(activeAttachment.name) ? (
                <iframe
                  src={previewUrl}
                  title={activeAttachment.name}
                  style={{
                    width: '100%',
                    height: '500px',
                    border: 'none',
                    borderRadius: '0.5rem',
                  }}
                />
              ) : null}
            </div>
          ) : (
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '3rem',
                backgroundColor: '#f9fafb',
              }}
            >
              <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>
                {getFileIcon(activeAttachment.name)}
              </div>
              <div style={{ marginBottom: '0.5rem', fontWeight: 500, color: '#374151' }}>
                此文件类型暂不支持预览
              </div>
              <div style={{ fontSize: '0.875rem', color: '#6b7280', marginBottom: '1rem' }}>
                请点击下方按钮下载文件后查看
              </div>
              <button
                onClick={handleDownload}
                disabled={isDownloading}
                style={{
                  padding: '0.75rem 1.5rem',
                  backgroundColor: '#3b82f6',
                  color: 'white',
                  border: 'none',
                  borderRadius: '0.375rem',
                  cursor: isDownloading ? 'not-allowed' : 'pointer',
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  opacity: isDownloading ? 0.7 : 1,
                  transition: 'all 0.2s',
                }}
              >
                {isDownloading ? '下载中...' : '下载文件'}
              </button>
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '1rem 1.5rem',
            borderTop: '1px solid #e5e7eb',
            backgroundColor: '#f9fafb',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', color: '#6b7280' }}>
              <span>上传时间: {formatDate(activeAttachment.createdAt)}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button
              onClick={handleDownload}
              disabled={isDownloading}
              style={{
                padding: '0.5rem 1rem',
                backgroundColor: '#3b82f6',
                color: 'white',
                border: 'none',
                borderRadius: '0.375rem',
                cursor: isDownloading ? 'not-allowed' : 'pointer',
                fontSize: '0.875rem',
                fontWeight: 500,
                opacity: isDownloading ? 0.7 : 1,
                transition: 'all 0.2s',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <span>⬇️</span>
              {isDownloading ? '下载中...' : '下载'}
            </button>
            <button
              onClick={handleClose}
              style={{
                padding: '0.5rem 1rem',
                backgroundColor: 'white',
                color: '#374151',
                border: '1px solid #d1d5db',
                borderRadius: '0.375rem',
                cursor: 'pointer',
                fontSize: '0.875rem',
                fontWeight: 500,
                transition: 'all 0.2s',
              }}
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
