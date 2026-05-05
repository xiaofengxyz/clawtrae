import React from 'react';
import ReactECharts from 'echarts-for-react';
import { useDashboardStats } from '../hooks';
import { formatCurrency } from '../utils';

interface ChartCardProps {
  title: string;
  children: React.ReactNode;
}

const ChartCard: React.FC<ChartCardProps> = ({ title, children }) => (
  <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
    <div className="px-4 py-3 border-b border-gray-100">
      <h3 className="font-semibold text-gray-900">{title}</h3>
    </div>
    <div className="p-4">{children}</div>
  </div>
);

const LoadingSpinner: React.FC = () => (
  <div className="flex items-center justify-center h-64">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
  </div>
);

const ErrorDisplay: React.FC<{ message: string }> = ({ message }) => (
  <div className="flex flex-col items-center justify-center h-64 text-red-500">
    <div className="text-4xl mb-2">⚠️</div>
    <p>{message}</p>
  </div>
);

export const DifferencesByTypeChart: React.FC = () => {
  const { data: stats, isLoading, error } = useDashboardStats();

  if (isLoading) return <LoadingSpinner />;
  if (error) return <ErrorDisplay message={error instanceof Error ? error.message : '加载失败'} />;
  if (!stats) return null;

  const option = {
    tooltip: {
      trigger: 'item',
      formatter: (params: { name: string; value: number; percent: number }) => {
        return `${params.name}: ${params.value} 条 (${params.percent}%)`;
      },
    },
    legend: {
      orient: 'vertical',
      right: '5%',
      top: 'center',
    },
    series: [
      {
        name: '差异类型',
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['35%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 10,
          borderColor: '#fff',
          borderWidth: 2,
        },
        label: {
          show: false,
          position: 'center',
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 16,
            fontWeight: 'bold',
          },
        },
        labelLine: {
          show: false,
        },
        data: stats.byType.map((item) => ({
          value: item.count,
          name: getTypeLabel(item.type),
        })),
      },
    ],
    color: ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'],
  };

  return (
    <ChartCard title="差异类型分布">
      <ReactECharts option={option} style={{ height: '300px' }} />
    </ChartCard>
  );
};

export const DifferencesBySeverityChart: React.FC = () => {
  const { data: stats, isLoading, error } = useDashboardStats();

  if (isLoading) return <LoadingSpinner />;
  if (error) return <ErrorDisplay message={error instanceof Error ? error.message : '加载失败'} />;
  if (!stats) return null;

  const option = {
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'shadow',
      },
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: stats.bySeverity.map((item) => getSeverityLabel(item.severity)),
      axisLabel: {
        rotate: 0,
      },
    },
    yAxis: [
      {
        type: 'value',
        name: '数量',
        position: 'left',
      },
      {
        type: 'value',
        name: '金额',
        position: 'right',
        axisLabel: {
          formatter: (value: number) => formatCurrency(value),
        },
      },
    ],
    series: [
      {
        name: '差异数量',
        type: 'bar',
        data: stats.bySeverity.map((item) => item.count),
        itemStyle: {
          color: '#3B82F6',
        },
      },
      {
        name: '涉及金额',
        type: 'line',
        yAxisIndex: 1,
        data: stats.bySeverity.map((item) => item.amount),
        itemStyle: {
          color: '#EF4444',
        },
      },
    ],
  };

  return (
    <ChartCard title="差异严重程度分布">
      <ReactECharts option={option} style={{ height: '300px' }} />
    </ChartCard>
  );
};

export const DifferencesTrendChart: React.FC = () => {
  const { data: stats, isLoading, error } = useDashboardStats();

  if (isLoading) return <LoadingSpinner />;
  if (error) return <ErrorDisplay message={error instanceof Error ? error.message : '加载失败'} />;
  if (!stats) return null;

  const option = {
    tooltip: {
      trigger: 'axis',
    },
    legend: {
      data: ['新增差异', '已解决'],
      top: 0,
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '15%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: stats.trendData.map((item) => item.date),
    },
    yAxis: {
      type: 'value',
      name: '数量',
    },
    series: [
      {
        name: '新增差异',
        type: 'line',
        smooth: true,
        data: stats.trendData.map((item) => item.open),
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(59, 130, 246, 0.5)' },
              { offset: 1, color: 'rgba(59, 130, 246, 0.05)' },
            ],
          },
        },
        itemStyle: {
          color: '#3B82F6',
        },
      },
      {
        name: '已解决',
        type: 'line',
        smooth: true,
        data: stats.trendData.map((item) => item.resolved),
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(16, 185, 129, 0.5)' },
              { offset: 1, color: 'rgba(16, 185, 129, 0.05)' },
            ],
          },
        },
        itemStyle: {
          color: '#10B981',
        },
      },
    ],
  };

  return (
    <ChartCard title="差异趋势 (近7天)">
      <ReactECharts option={option} style={{ height: '300px' }} />
    </ChartCard>
  );
};

export const DashboardStats: React.FC = () => {
  const { data: stats, isLoading, error } = useDashboardStats();

  if (isLoading) return <LoadingSpinner />;
  if (error) return <ErrorDisplay message={error instanceof Error ? error.message : '加载失败'} />;
  if (!stats) return null;

  const statCards = [
    {
      title: '总差异数',
      value: stats.totalDifferences,
      icon: '📊',
      color: 'bg-blue-50 text-blue-700',
    },
    {
      title: '待处理',
      value: stats.openDifferences + stats.investigatingDifferences,
      icon: '⚠️',
      color: 'bg-amber-50 text-amber-700',
    },
    {
      title: '已解决',
      value: stats.resolvedDifferences + stats.ignoredDifferences,
      icon: '✅',
      color: 'bg-green-50 text-green-700',
    },
    {
      title: '涉及金额',
      value: formatCurrency(stats.totalAmount),
      icon: '💰',
      color: 'bg-purple-50 text-purple-700',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {statCards.map((card, index) => (
        <div
          key={index}
          className={`rounded-lg p-4 flex items-center gap-4 ${card.color}`}
        >
          <div className="text-3xl">{card.icon}</div>
          <div>
            <p className="text-sm opacity-75">{card.title}</p>
            <p className="text-2xl font-bold">{card.value}</p>
          </div>
        </div>
      ))}
    </div>
  );
};

function getTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    amount_mismatch: '金额不匹配',
    date_mismatch: '日期不匹配',
    missing_bank: '银行缺失',
    missing_system: '系统缺失',
    duplicate: '重复',
    other: '其他',
  };
  return labels[type] || type;
}

function getSeverityLabel(severity: string): string {
  const labels: Record<string, string> = {
    critical: '严重',
    high: '高',
    medium: '中',
    low: '低',
  };
  return labels[severity] || severity;
}
