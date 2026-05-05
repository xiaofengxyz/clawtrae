import React, { useEffect, useRef } from 'react';
import {
  useSelectionStore,
  useUIStore,
  useAttachments,
  useAttachmentPreviewUrl,
} from '../hooks';
import { formatFileSize, getAttachmentTypeLabel, isPreviewable } from '../utils';
import { AttachmentPreview } from '../types';

interface AttachmentPreviewModalProps {
  attachment: AttachmentPreview;
  onClose: () => void;
}

const ImagePreview: React.FC<{ url: string; name: string }> = ({ url, name }) => (
  <div className="flex items-center justify-center h-full p-4">
    <img
      src={url}
      alt={name}
      className="max-w-full max-h-full object-contain"
    />
  </div>
);

const PdfPreview: React.FC<{ url: string; name: string }> = ({ url, name }) => (
  <div className="h-full w-full">
    <iframe
      src={url}
      title={name}
      className="w-full h-full border-0"
    />
  </div>
);

const TextPreview: React.FC<{ url: string }> = ({ url }) => {
  const [content, setContent] = React.useState<string>('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  useEffect(() => {
    const fetchText = async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Failed to fetch');
        const text = await response.text();
        setContent(text);
      } catch (e) {
        setError('无法预览文本内容');
      } finally {
        setLoading(false);
      }
    };
    fetchText();
  }, [url]);

  if (loading) return <div className="flex items-center justify-center h-full">加载中...</div>;
  if (error) return <div className="flex items-center justify-center h-full text-red-500">{error}</div>;

  return (
    <pre className="h-full w-full overflow-auto p-4 bg-gray-50 text-sm font-mono whitespace-pre-wrap">
      {content}
    </pre>
  );
};

const UnsupportedPreview: React.FC<{ name: string; mimeType: string }> = ({ name, mimeType }) => (
  <div className="flex flex-col items-center justify-center h-full p-8">
    <div className="text-6xl mb-4">📄</div>
    <h3 className="text-lg font-semibold mb-2">{name}</h3>
    <p className="text-gray-500 mb-4">不支持的文件类型: {mimeType}</p>
    <p className="text-sm text-gray-400">请下载文件后使用其他程序打开</p>
  </div>
);

export const AttachmentPreviewModal: React.FC<AttachmentPreviewModalProps> = ({
  attachment,
  onClose,
}) => {
  const { data: previewUrl } = useAttachmentPreviewUrl(attachment.id);
  const modalRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const lastFocusedRef = useRef<Element | null>(null);

  useEffect(() => {
    lastFocusedRef.current = document.activeElement;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    
    if (closeButtonRef.current) {
      closeButtonRef.current.focus();
    }

    return () => {
      document.body.style.overflow = '';
      if (lastFocusedRef.current && 'focus' in lastFocusedRef.current) {
        (lastFocusedRef.current as HTMLElement).focus();
      }
    };
  }, []);

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const renderPreview = () => {
    const url = previewUrl || attachment.url;
    
    if (!attachment.isPreviewable) {
      return <UnsupportedPreview name={attachment.name} mimeType={attachment.mimeType} />;
    }

    switch (attachment.previewType) {
      case 'image':
        return <ImagePreview url={url} name={attachment.name} />;
      case 'pdf':
        return <PdfPreview url={url} name={attachment.name} />;
      case 'text':
        return <TextPreview url={url} />;
      default:
        return <UnsupportedPreview name={attachment.name} mimeType={attachment.mimeType} />;
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
      onClick={handleBackdropClick}
    >
      <div
        ref={modalRef}
        className="bg-white rounded-lg shadow-2xl w-full max-w-6xl h-[80vh] flex flex-col"
      >
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center gap-3">
            <div className="text-2xl">
              {attachment.previewType === 'image' ? '🖼️' :
               attachment.previewType === 'pdf' ? '📑' :
               attachment.previewType === 'text' ? '📝' : '📄'}
            </div>
            <div>
              <h2 className="font-semibold text-lg">{attachment.name}</h2>
              <p className="text-sm text-gray-500">
                {getAttachmentTypeLabel(attachment.type)} · {formatFileSize(0)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={attachment.url}
              download={attachment.name}
              className="px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 rounded transition-colors"
            >
              下载
            </a>
            <button
              ref={closeButtonRef}
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded transition-colors"
              aria-label="关闭"
            >
              ✕
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden">
          {renderPreview()}
        </div>
      </div>
    </div>
  );
};

export const useAttachmentPreview = () => {
  const { previewAttachment, setPreviewAttachment, closePreview } = useSelectionStore();
  
  const openPreview = (attachment: AttachmentPreview) => {
    setPreviewAttachment(attachment);
  };

  return {
    previewAttachment,
    openPreview,
    closePreview,
  };
};
