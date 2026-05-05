import {
  VoucherAttachment,
  AttachmentPreview,
  AttachmentType,
  AttachmentStatus,
  Id,
} from '../types';

export const PREVIEWABLE_MIME_TYPES = {
  image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'],
  pdf: ['application/pdf'],
  text: ['text/plain', 'text/csv', 'text/html', 'application/json'],
} as const;

export const isPreviewable = (mimeType: string): boolean => {
  return Object.values(PREVIEWABLE_MIME_TYPES).some((types) => types.includes(mimeType));
};

export const getPreviewType = (mimeType: string): 'image' | 'pdf' | 'text' | 'other' => {
  if (PREVIEWABLE_MIME_TYPES.image.includes(mimeType)) return 'image';
  if (PREVIEWABLE_MIME_TYPES.pdf.includes(mimeType)) return 'pdf';
  if (PREVIEWABLE_MIME_TYPES.text.includes(mimeType)) return 'text';
  return 'other';
};

export const createAttachmentPreview = (attachment: VoucherAttachment): AttachmentPreview => {
  return {
    id: attachment.id,
    name: attachment.name,
    type: attachment.type,
    mimeType: attachment.mimeType,
    url: attachment.url,
    thumbnailUrl: attachment.thumbnailUrl,
    isPreviewable: isPreviewable(attachment.mimeType),
    previewType: getPreviewType(attachment.mimeType),
  };
};

export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export const getAttachmentTypeLabel = (type: AttachmentType): string => {
  const labels: Record<AttachmentType, string> = {
    invoice: '发票',
    receipt: '收据',
    contract: '合同',
    statement: '对账单',
    other: '其他',
  };
  return labels[type] || '其他';
};

export const getAttachmentStatusLabel = (status: AttachmentStatus): string => {
  const labels: Record<AttachmentStatus, string> = {
    uploading: '上传中',
    ready: '已就绪',
    error: '错误',
    deleted: '已删除',
  };
  return labels[status] || '未知';
};

export const getFileExtension = (filename: string): string => {
  const parts = filename.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
};

export const getMimeTypeFromExtension = (extension: string): string => {
  const mimeTypes: Record<string, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    txt: 'text/plain',
    csv: 'text/csv',
    html: 'text/html',
    htm: 'text/html',
    json: 'application/json',
  };
  return mimeTypes[extension.toLowerCase()] || 'application/octet-stream';
};

export const validateAttachment = (
  file: File,
  options?: {
    maxSize?: number;
    allowedTypes?: string[];
  }
): {
  valid: boolean;
  errors: string[];
} => {
  const errors: string[] = [];
  const maxSize = options?.maxSize || 10 * 1024 * 1024;
  const allowedTypes = options?.allowedTypes;

  if (file.size > maxSize) {
    errors.push(`文件大小不能超过 ${formatFileSize(maxSize)}`);
  }

  if (allowedTypes && allowedTypes.length > 0) {
    const extension = getFileExtension(file.name);
    const mimeType = file.type || getMimeTypeFromExtension(extension);
    
    const isAllowed = allowedTypes.some((type) => {
      if (type.includes('*')) {
        const pattern = new RegExp(`^${type.replace('*', '.*')}$`);
        return pattern.test(mimeType);
      }
      return mimeType === type;
    });
    
    if (!isAllowed) {
      errors.push(`不支持的文件类型: ${mimeType}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

export const groupAttachmentsByType = (
  attachments: VoucherAttachment[]
): Map<AttachmentType, VoucherAttachment[]> => {
  const groups = new Map<AttachmentType, VoucherAttachment[]>();
  
  attachments.forEach((att) => {
    const existing = groups.get(att.type) || [];
    groups.set(att.type, [...existing, att]);
  });
  
  return groups;
};

export const getRelatedAttachments = (
  attachments: VoucherAttachment[],
  entityType: 'transaction' | 'difference',
  entityId: Id
): VoucherAttachment[] => {
  return attachments.filter(
    (att) => att.relatedEntityType === entityType && att.relatedEntityId === entityId
  );
};
