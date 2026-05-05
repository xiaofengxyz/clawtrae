import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  differenceApiToUse,
  type Difference,
  type ProcessingStatus,
  type Attachment,
} from '../api';
import { useDashboardStore, statusLabels } from '../state/useDashboardStore';
import { DifferenceList } from './DifferenceList';
import { EmptyState } from './EmptyState';

const statusOrder: ProcessingStatus[] = ['pending', 'reviewed', 'processed', 'ignored'];

const statusColors: Record<ProcessingStatus, string> = {
  pending: 'border-l-yellow-400 bg-yellow-50',
  processed: 'border-l-green-400 bg-green-50',
  ignored: 'border-l-gray-400 bg-gray-50',
  reviewed: 'border-l-blue-400 bg-blue-50',
};

const statusIcons: Record<ProcessingStatus, string> = {
  pending: '⏳',
  processed: '✓',
  ignored: '⊘',
  reviewed: '👁',
};

interface GroupHeaderProps {
  status: ProcessingStatus;
  count: number;
  isExpanded: boolean;
  onToggle: () => void;
}

function GroupHeader({ status, count, isExpanded, onToggle }: GroupHeaderProps) {
  return (
    <button
      onClick={onToggle}
      className={`w-full flex items-center justify-between p-4 rounded-t-lg border-l-4 ${statusColors[status]} hover:opacity-90 transition-opacity`}
    >
      <div className="flex items-center gap-3">
        <span className="text-xl">{statusIcons[status]}</span>
        <div className="text-left">
          <h3 className="text-base font-semibold text-gray-800">
            {statusLabels[status]}
          </h3>
          <p className="text-sm text-gray-500">
            {count} 条记录
          </p>
        </div>
      </div>
      <span
        className={`text-gray-500 transition-transform duration-200 ${
          isExpanded ? 'rotate-180' : ''
        }`}
      >
        ▼
      </span>
    </button>
  );
}

interface DifferenceGroupProps {
  status: ProcessingStatus;
  differences: Difference[];
  defaultExpanded?: boolean;
}

function DifferenceGroup({
  status,
  differences,
  defaultExpanded = true,
}: DifferenceGroupProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  if (differences.length === 0) {
    return null;
  }

  return (
    <div className="bg-white rounded-lg shadow-sm overflow-hidden">
      <GroupHeader
        status={status}
        count={differences.length}
        isExpanded={isExpanded}
        onToggle={() => setIsExpanded(!isExpanded)}
      />
      {isExpanded && (
        <div className="p-4 border border-t-0 border-gray-200 rounded-b-lg">
          <DifferenceList differences={differences} />
        </div>
      )}
    </div>
  );
}

export function DifferenceGroups() {
  const queryClient = useQueryClient();
  const { filters, addNotification } = useDashboardStore((state) => ({
    filters: state.filters,
    addNotification: state.addNotification,
  }));

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['differences', 'grouped', filters],
    queryFn: () => differenceApiToUse.getDifferences({ pageSize: 1000, ...filters }),
  });

  const groupedDifferences = useMemo(() => {
    const groups: Record<ProcessingStatus, Difference[]> = {
      pending: [],
      processed: [],
      ignored: [],
      reviewed: [],
    };

    if (!data?.data) {
      return groups;
    }

    data.data.forEach((diff) => {
      if (groups[diff.status]) {
        groups[diff.status].push(diff);
      }
    });

    return groups;
  }, [data?.data]);

  const totalCount = useMemo(() => {
    return Object.values(groupedDifferences).reduce((sum, arr) => sum + arr.length, 0);
  }, [groupedDifferences]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        {statusOrder.map((status) => (
          <div key={status} className="bg-white rounded-lg shadow-sm overflow-hidden">
            <div className={`p-4 border-l-4 animate-pulse ${statusColors[status]}`}>
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 bg-gray-200 rounded" />
                <div>
                  <div className="h-5 w-24 bg-gray-200 rounded mb-1" />
                  <div className="h-4 w-16 bg-gray-200 rounded" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    const message = error instanceof Error ? error.message : '加载失败';
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
        <div className="text-red-500 text-4xl mb-2">⚠</div>
        <h3 className="text-sm font-medium text-red-800 mb-1">加载分组数据失败</h3>
        <p className="text-sm text-red-600 mb-4">{message}</p>
        <button
          onClick={() => refetch()}
          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
        >
          重试
        </button>
      </div>
    );
  }

  if (totalCount === 0) {
    return (
      <div className="text-center py-12 bg-white rounded-lg shadow-sm">
        <EmptyState />
        <h3 className="mt-4 text-lg font-medium text-gray-700">暂无对账差异</h3>
        <p className="mt-1 text-sm text-gray-500">
          {Object.keys(filters).length > 0
            ? '当前筛选条件下没有匹配的记录，请尝试调整筛选条件'
            : '所有对账记录已处理完成'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="text-sm text-gray-500">
          共 <span className="font-medium text-gray-700">{totalCount}</span> 条差异记录
        </div>
        <div className="flex items-center gap-4 text-sm">
          {statusOrder.map((status) => (
            <div key={status} className="flex items-center gap-1">
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  status === 'pending'
                    ? 'bg-yellow-500'
                    : status === 'processed'
                    ? 'bg-green-500'
                    : status === 'ignored'
                    ? 'bg-gray-500'
                    : 'bg-blue-500'
                }`}
              />
              <span className="text-gray-600">
                {statusLabels[status]}: {groupedDifferences[status].length}
              </span>
            </div>
          ))}
        </div>
      </div>

      {statusOrder.map((status) => (
        <DifferenceGroup
          key={status}
          status={status}
          differences={groupedDifferences[status]}
          defaultExpanded={status === 'pending' || status === 'reviewed'}
        />
      ))}
    </div>
  );
}
