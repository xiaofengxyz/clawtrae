import { NotificationType } from '../types';

export type AppError = {
  message: string;
  code?: string;
  status?: number;
  requestId?: string;
  originalError?: unknown;
};

export const DEFAULT_ERROR_MESSAGE = '操作失败，请稍后重试';
export const NETWORK_ERROR_MESSAGE = '网络连接失败，请检查网络';
export const TIMEOUT_ERROR_MESSAGE = '请求超时，请稍后重试';
export const UNAUTHORIZED_ERROR_MESSAGE = '未授权，请重新登录';
export const FORBIDDEN_ERROR_MESSAGE = '没有权限执行此操作';
export const NOT_FOUND_ERROR_MESSAGE = '资源不存在';
export const SERVER_ERROR_MESSAGE = '服务器错误，请稍后重试';

export const extractErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }
  
  if (typeof error === 'string') {
    return error;
  }
  
  if (typeof error === 'object' && error !== null) {
    const errObj = error as Record<string, unknown>;
    if (typeof errObj.message === 'string') {
      return errObj.message;
    }
    if (typeof errObj.error === 'string') {
      return errObj.error;
    }
  }
  
  return DEFAULT_ERROR_MESSAGE;
};

export const classifyError = (error: unknown): { type: NotificationType; message: string } => {
  const message = extractErrorMessage(error);
  
  if (message.includes('HTTP 401') || message.includes('unauthorized') || message.includes('未授权')) {
    return { type: 'error', message: UNAUTHORIZED_ERROR_MESSAGE };
  }
  
  if (message.includes('HTTP 403') || message.includes('forbidden') || message.includes('没有权限')) {
    return { type: 'error', message: FORBIDDEN_ERROR_MESSAGE };
  }
  
  if (message.includes('HTTP 404') || message.includes('not found') || message.includes('不存在')) {
    return { type: 'error', message: NOT_FOUND_ERROR_MESSAGE };
  }
  
  if (message.includes('HTTP 5') || message.includes('server') || message.includes('服务器')) {
    return { type: 'error', message: SERVER_ERROR_MESSAGE };
  }
  
  if (message.includes('timeout') || message.includes('超时')) {
    return { type: 'error', message: TIMEOUT_ERROR_MESSAGE };
  }
  
  if (message.includes('network') || message.includes('网络')) {
    return { type: 'error', message: NETWORK_ERROR_MESSAGE };
  }
  
  return { type: 'error', message };
};

export const createReassignSuccessNotification = (carrierName: string) => ({
  type: 'success' as NotificationType,
  title: '改派成功',
  message: `调度单已成功改派给 ${carrierName}`,
});

export const createReassignErrorNotification = (error: unknown) => {
  const { message } = classifyError(error);
  return {
    type: 'error' as NotificationType,
    title: '改派失败',
    message,
  };
};

export const createSameGroupNotification = () => ({
  type: 'warning' as NotificationType,
  title: '无需改派',
  message: '调度单已在当前分组中',
});

export const createRefreshNotification = () => ({
  type: 'info' as NotificationType,
  title: '数据刷新',
  message: '正在刷新调度单数据...',
});

export const createSelectOrderNotification = (orderNo: string) => ({
  type: 'info' as NotificationType,
  title: '查看调度单',
  message: `正在查看调度单 ${orderNo}`,
});

export const createWarehouseGroupDragNotification = () => ({
  type: 'info' as NotificationType,
  title: '提示',
  message: '按仓库分组时暂不支持拖拽改派，请切换到按承运商分组',
});

export const tryCatchWrapper = async <T>(
  fn: () => Promise<T>,
  fallbackValue?: T
): Promise<{ data: T; requestId: string }> => {
  try {
    const result = await fn();
    return { data: result, requestId: 'success' };
  } catch (error) {
    if (fallbackValue !== undefined) {
      return { data: fallbackValue, requestId: 'fallback' };
    }
    throw error;
  }
};
