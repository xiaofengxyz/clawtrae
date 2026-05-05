import React, { useCallback } from 'react';
import {
  useAttachments,
  useUploadAttachment,
  useDeleteAttachment,
  useSelectionStore,
  useUIStore,
} from '../hooks';
import {
  formatFileSize,
  getAttachmentTypeLabel,
  createAttachmentPreview,
  validateAttachment,
  isPreviewable,
} from '../utils';
import { AttachmentType, Id } from '../types';

interface AttachmentListProps {
  relatedEntityType: 'transaction' | 'difference';
  relatedEntityId: Id;
  showUpload?: boolean;
}

const defaultAllowedTypes = [
  'image/*',
  'application/pdf',
  'text/*',
];

const defaultMaxSize = 10 * 1024 * 1024;

export const AttachmentList: React.FC<AttachmentListProps> = ({
  relatedEntityType,
  relatedEntityId,
  showUpload = true,
}) => {
  const { data: attachments, isLoading, refetch } = useAttachments({
    relatedEntityType,
    relatedEntityId,
  });
  const uploadMutation = useUploadAttachment();
  const deleteMutation = useDeleteAttachment();
  const { showNotification, showError } = useUIStore();
  const { setPreviewAttachment } = useSelectionStore();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;

      for (const file of Array.from(files)) {
        const validation = validateAttachment(file, {
          maxSize: defaultMaxSize,
          allowedTypes: defaultAllowedTypes,
        });

        if (!validation.valid) {
          showError(validation.errors.join(', '));
          continue;
        }

        try {
          await uploadMutation.mutateAsync({
            file,
            type: 'other' as AttachmentType,
            relatedEntityType,
            relatedEntityId,
          });
          showNotification({
            type: 'success',
            title: '上传成功',
            message: `${file.name} 已上传`,
          });
        } catch (error) {
          showError(error instanceof Error ? error.message : '上传失败');
        }
      }

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      
      refetch();
    },
    [relatedEntityType, relatedEntityId, uploadMutation, showNotification, showError, refetch]
  );

  const handleDelete = useCallback(
    async (id: Id, name: string) => {
      if (!window.confirm(`确定要删除附件 "${name}" 吗？`)) {
        return;
      }

      try {
        await deleteMutation.mutateAsync(id);
        showNotification({
          type: 'success',
          title: '删除成功',
          message: `${name} 已删除`,
        });
        refetch();
      } catch (error) {
        showError(error instanceof Error ? error.message : '删除失败');
      }
    },
    [deleteMutation, showNotification, showError, refetch]
  );

  const handlePreview = useCallback(
    (attachment: Parameters<typeof createAttachmentPreview>[0]) => {
      const preview = createAttachmentPreview(attachment);
      setPreviewAttachment(preview);
    },
    [setPreviewAttachment]
  );

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const attachmentList = attachments?.data || [];

  return (
    <div className="space-y-4">
      {showUpload && (
        <div className="flex items-center gap-4">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={defaultAllowedTypes.join(',')}
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            onClick={triggerFileInput}
            disabled={uploadMutation.isPending}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          >
            {uploadMutation.isPending ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                上传中...
              </>
            ) : (
              <>
                <span>📎</span>
                上传附件
              </>
            )}
          </button>
          <p className="text-sm text-gray-500">
            支持图片、PDF、文本文件，单个文件最大 {formatFileSize(defaultMaxSize)}
          </p>
        </div>
      )}

      {attachmentList.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <div className="text-4xl mb-2">📁</div>
          <p>暂无附件</p>
        </div>
      ) : (
        <div className="space-y-2">
          {attachmentList.map((attachment) => (
            <div
              key={attachment.id}
              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="text-2xl flex-shrink-0">
                  {attachment.mimeType.startsWith('image/') ? '🖼️' :
                   attachment.mimeType === 'application/pdf' ? '📑' :
                   attachment.mimeType.startsWith('text/') ? '📝' : '📄'}
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-gray-900 truncate" title={attachment.name}>
                    {attachment.name}
                  </p>
                  <p className="text-sm text-gray-500">
                    {getAttachmentTypeLabel(attachment.type)} · {formatFileSize(attachment.size)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {isPreviewable(attachment.mimeType) && (
                  <button
                    onClick={() => handlePreview(attachment)}
                    className="px-3 py-1 text-sm text-blue-600 hover:bg-blue-50 rounded transition-colors"
                  >
                    预览
                  </button>
                )}
                <a
                  href={attachment.url}
                  download={attachment.name}
                  className="px-3 py-1 text-sm text-gray-600 hover:bg-gray-200 rounded transition-colors"
                >
                  下载
                </a>
                <button
                  onClick={() => handleDelete(attachment.id, attachment.name)}
                  disabled={deleteMutation.isPending}
                  className="px-3 py-1 text-sm text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-50"
                >
                  删除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
