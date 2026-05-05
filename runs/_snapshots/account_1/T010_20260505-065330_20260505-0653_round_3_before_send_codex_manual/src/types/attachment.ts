import { Id, Timestamp } from './common';

export type AttachmentType = 'invoice' | 'receipt' | 'contract' | 'statement' | 'other';
export type AttachmentStatus = 'uploading' | 'ready' | 'error' | 'deleted';

export interface VoucherAttachment extends Timestamp {
  id: Id;
  name: string;
  originalName: string;
  type: AttachmentType;
  mimeType: string;
  size: number;
  status: AttachmentStatus;
  url: string;
  thumbnailUrl?: string;
  relatedEntityType: 'transaction' | 'difference';
  relatedEntityId: Id;
  uploadedBy: string;
  metadata?: Record<string, unknown>;
}

export interface AttachmentPreview {
  id: Id;
  name: string;
  type: AttachmentType;
  mimeType: string;
  url: string;
  thumbnailUrl?: string;
  isPreviewable: boolean;
  previewType?: 'image' | 'pdf' | 'text' | 'other';
}

export interface AttachmentUploadInput {
  file: File;
  type: AttachmentType;
  relatedEntityType: 'transaction' | 'difference';
  relatedEntityId: Id;
}

export interface AttachmentFilterParams {
  type?: AttachmentType;
  status?: AttachmentStatus;
  relatedEntityType?: 'transaction' | 'difference';
  relatedEntityId?: Id;
  startDate?: string;
  endDate?: string;
}
