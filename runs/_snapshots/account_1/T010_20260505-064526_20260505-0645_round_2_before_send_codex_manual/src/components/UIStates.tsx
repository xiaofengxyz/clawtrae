import React, { ReactNode } from 'react';
import { isApiError, isNetworkError, getErrorMessage } from '../utils';

interface ErrorHandlerProps {
  error: unknown;
  onRetry?: () => void;
  onDismiss?: () => void;
  title?: string;
  showRetry?: boolean;
  showDismiss?: boolean;
}

export const ErrorMessage: React.FC<ErrorHandlerProps> = ({
  error,
  onRetry,
  onDismiss,
  title = '操作失败',
  showRetry = true,
  showDismiss = false,
}) => {
  const message = getErrorMessage(error);
  const code = isApiError(error) ? error.code : undefined;
  const isNetwork = isNetworkError(error);

  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-4">
      <div className="flex items-start gap-3">
        <div className="text-red-500 text-xl flex-shrink-0">
          {isNetwork ? '🌐' : '❌'}
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-semibold text-red-800">
            {isNetwork ? '网络错误' : title}
          </h4>
          <p className="text-red-700 text-sm mt-1">{message}</p>
          {code && (
            <p className="text-red-500 text-xs mt-1">错误代码: {code}</p>
          )}
        </div>
      </div>
      <div className="flex gap-2 mt-4">
        {showRetry && onRetry && (
          <button
            onClick={onRetry}
            className="px-3 py-1.5 text-sm bg-red-100 text-red-700 hover:bg-red-200 rounded transition-colors"
          >
            重试
          </button>
        )}
        {showDismiss && onDismiss && (
          <button
            onClick={onDismiss}
            className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded transition-colors"
          >
            关闭
          </button>
        )}
      </div>
    </div>
  );
};

interface LoadingStateProps {
  message?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const LoadingSpinner: React.FC<LoadingStateProps> = ({
  message = '加载中...',
  size = 'md',
}) => {
  const sizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-8 w-8',
    lg: 'h-12 w-12',
  };

  return (
    <div className="flex flex-col items-center justify-center p-4">
      <div
        className={`animate-spin rounded-full border-2 border-gray-200 border-t-blue-600 ${sizeClasses[size]}`}
      />
      {message && (
        <p className="mt-2 text-gray-500 text-sm">{message}</p>
      )}
    </div>
  );
};

interface PageLoaderProps {
  message?: string;
}

export const PageLoader: React.FC<PageLoaderProps> = ({ message = '加载中...' }) => {
  return (
    <div className="min-h-[400px] flex items-center justify-center">
      <LoadingSpinner message={message} size="lg" />
    </div>
  );
};

interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title = '暂无数据',
  description = '这里还没有任何内容',
  icon,
  action,
}) => {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4">
      <div className="text-5xl mb-4">
        {icon || '📭'}
      </div>
      <h3 className="text-lg font-semibold text-gray-900 mb-1">{title}</h3>
      <p className="text-gray-500 text-sm mb-4">{description}</p>
      {action}
    </div>
  );
};

interface QueryStateHandlerProps<T> {
  isLoading: boolean;
  error: unknown;
  data?: T;
  onRetry?: () => void;
  loadingMessage?: string;
  emptyState?: ReactNode;
  children: (data: T) => ReactNode;
}

export function QueryStateHandler<T>({
  isLoading,
  error,
  data,
  onRetry,
  loadingMessage,
  emptyState,
  children,
}: QueryStateHandlerProps<T>): ReactNode {
  if (isLoading) {
    return <PageLoader message={loadingMessage} />;
  }

  if (error) {
    return (
      <div className="p-4">
        <ErrorMessage error={error} onRetry={onRetry} />
      </div>
    );
  }

  if (!data || (Array.isArray(data) && data.length === 0)) {
    return emptyState || <EmptyState />;
  }

  return <>{children(data)}</>;
}

export const useQueryStatus = <T>({
  isLoading,
  error,
  data,
}: {
  isLoading: boolean;
  error: unknown;
  data?: T;
}) => {
  return {
    isLoading,
    hasError: !!error,
    hasData: !!data && (!Array.isArray(data) || data.length > 0),
    isEmpty: !isLoading && !error && (!data || (Array.isArray(data) && data.length === 0)),
  };
};
