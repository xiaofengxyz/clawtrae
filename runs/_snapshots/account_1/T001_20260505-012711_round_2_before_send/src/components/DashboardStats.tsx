import React from 'react';
import ReactECharts from 'echarts-for-react';
import { useReconciliationDiffs, useDiffGroups } from '../hooks/useApi';

interface DashboardStatsProps {
  onViewGroupDiffs: (groupId: string) => void;
}

export function DashboardStats({ onViewGroupDiffs }: DashboardStatsProps) {
  const { data: diffsData } = useReconciliationDiffs({ pageSize: 1000 });
  const { data: groupsData } = useDiffGroups({ pageSize: 100 });

  const diffs = diffsData?.items || [];
  const groups = groupsData?.items || [];

  const stats = React.useMemo(() => {
    const statusCounts: Record<string, number> = {};
    const typeCounts: Record<string, number> = {};
    let totalAmount = 0;

    diffs.forEach((diff) => {
      statusCounts[diff.status] = (statusCounts[diff.status] || 0) + 1;
      typeCounts[diff.diffType] = (typeCounts[diff.diffType] || 0) + 1;
      if (diff.difference) {
        totalAmount += Math.abs(diff.difference);
      }
    });

    return { statusCounts, typeCounts, totalAmount };
  }, [diffs]);

  const typeChartOption = {
    tooltip: { trigger: 'item' },
    legend: { orient: 'vertical', left: 'left' },
    series: [
      {
        name: '差异类型',
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
        label: { show: true, position: 'outside' },
        emphasis: {
          label: { show: true, fontSize: 14, fontWeight: 'bold' },
        },
        data: Object.entries(stats.typeCounts).map(([key, value]) => ({
          value,
          name: getDiffTypeName(key),
        })),
      },
    ],
  };

  const statusChartOption = {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'category',
      data: Object.keys(stats.statusCounts).map(getStatusName),
    },
    yAxis: { type: 'value' },
    series: [
      {
        data: Object.values(stats.statusCounts),
        type: 'bar',
        itemStyle: {
          color: (params: any) => {
            const colors: Record<string, string> = {
              pending: '#f59e0b',
              reviewed: '#3b82f6',
              resolved: '#22c55e',
              ignored: '#6b7280',
            };
            const statusKeys = Object.keys(stats.statusCounts);
            return colors[statusKeys[params.dataIndex]] || '#6366f1';
          },
        },
      },
    ],
  };

  return (
    <div className="p-4 space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          title="总差异数"
          value={diffs.length.toString()}
          trend="+0"
          trendType="neutral"
        />
        <StatCard
          title="待处理"
          value={(stats.statusCounts.pending || 0).toString()}
          trend="+0"
          trendType="warning"
        />
        <StatCard
          title="已解决"
          value={(stats.statusCounts.resolved || 0).toString()}
          trend="+0"
          trendType="success"
        />
        <StatCard
          title="差异总金额"
          value={`¥${stats.totalAmount.toFixed(2)}`}
          trend="+0"
          trendType="neutral"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow-sm border p-4">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">差异类型分布</h3>
          <ReactECharts option={typeChartOption} style={{ height: '300px' }} />
        </div>

        <div className="bg-white rounded-lg shadow-sm border p-4">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">状态统计</h3>
          <ReactECharts option={statusChartOption} style={{ height: '300px' }} />
        </div>
      </div>

      {groups.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border p-4">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">活跃分组</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {groups.slice(0, 6).map((group) => (
              <div
                key={group.id}
                className="p-4 border rounded-lg hover:bg-gray-50 cursor-pointer transition-colors"
                onClick={() => onViewGroupDiffs(group.id)}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium text-gray-900 truncate">{group.name}</span>
                  <span
                    className={`px-2 py-0.5 text-xs rounded ${
                      group.status === 'closed'
                        ? 'bg-gray-100 text-gray-600'
                        : group.status === 'reviewing'
                        ? 'bg-yellow-100 text-yellow-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {group.status === 'open' ? '处理中' : group.status === 'reviewing' ? '审核中' : '已关闭'}
                  </span>
                </div>
                <div className="text-sm text-gray-500">
                  {group.totalDiffs} 条差异
                  {group.totalAmount !== undefined && (
                    <span className="ml-2">· ¥{Math.abs(group.totalAmount).toFixed(2)}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface StatCardProps {
  title: string;
  value: string;
  trend: string;
  trendType: 'success' | 'warning' | 'neutral';
}

function StatCard({ title, value, trend, trendType }: StatCardProps) {
  const trendColors = {
    success: 'text-green-600',
    warning: 'text-red-600',
    neutral: 'text-gray-500',
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border p-4">
      <div className="text-sm text-gray-500 mb-1">{title}</div>
      <div className="text-2xl font-bold text-gray-900">{value}</div>
      <div className={`text-sm mt-1 ${trendColors[trendType]}`}>
        {trend}
      </div>
    </div>
  );
}

function getDiffTypeName(type: string): string {
  const map: Record<string, string> = {
    amount_mismatch: '金额不匹配',
    missing_book: '账面缺失',
    missing_bank: '银行缺失',
    date_mismatch: '日期不匹配',
    duplicate: '重复记录',
  };
  return map[type] || type;
}

function getStatusName(status: string): string {
  const map: Record<string, string> = {
    pending: '待处理',
    reviewed: '已查看',
    resolved: '已解决',
    ignored: '已忽略',
  };
  return map[status] || status;
}
