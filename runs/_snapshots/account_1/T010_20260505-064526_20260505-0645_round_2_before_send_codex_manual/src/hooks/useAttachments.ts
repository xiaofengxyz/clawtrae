import { useQuery, useMutation, UseQueryResult, UseMutationResult } from '@tanstack/react-query';
import {
  VoucherAttachment,
  PaginatedResponse,
  AttachmentFilterParams,
  Id,
} from '../types';
import { attachmentApi } from '../api';
import { queryKeys, invalidateAttachmentQueries } from './queryClient';

export const useAttachments = (
  params?: AttachmentFilterParams & { page?: number; pageSize?: number }
): UseQueryResult<PaginatedResponse<VoucherAttachment>> => {
  return useQuery({
    queryKey: queryKeys.attachments.list({
      relatedEntityType: params?.relatedEntityType,
      relatedEntityId: params?.relatedEntityId,
    }),
    queryFn: () => attachmentApi.getAttachments(params),
  });
};

export const useAttachment = (id: Id): UseQueryResult<VoucherAttachment> => {
  return useQuery({
    queryKey: queryKeys.attachments.detail(id),
    queryFn: () => attachmentApi.getAttachment(id),
    enabled: !!id,
  });
};

export const useUploadAttachment = (): UseMutationResult<
  VoucherAttachment,
  Error,
  {
    file: File;
    type: string;
    relatedEntityType: 'transaction' | 'difference';
    relatedEntityId: Id;
  }
> => {
  return useMutation({
    mutationFn: ({ file, type, relatedEntityType, relatedEntityId }) =>
      attachmentApi.uploadAttachment(file, type as any, relatedEntityType, relatedEntityId),
    onSuccess: () => {
      invalidateAttachmentQueries();
    },
  });
};

export const useDeleteAttachment = (): UseMutationResult<void, Error, Id> => {
  return useMutation({
    mutationFn: (id) => attachmentApi.deleteAttachment(id),
    onSuccess: () => {
      invalidateAttachmentQueries();
    },
  });
};

export const useAttachmentPreviewUrl = (id: Id): UseQueryResult<string> => {
  return useQuery({
    queryKey: [...queryKeys.attachments.detail(id), 'preview'],
    queryFn: () => attachmentApi.getPreviewUrl(id),
    enabled: !!id,
  });
};
