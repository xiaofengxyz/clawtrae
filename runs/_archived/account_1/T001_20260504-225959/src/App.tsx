import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NotificationContainer } from './components/NotificationContainer';
import { AttachmentPreviewModal } from './components/AttachmentPreviewModal';
import { BatchProcessModal } from './components/BatchProcessModal';
import { FilterBar } from './components/FilterBar';
import { DifferenceGroups } from './components/DifferenceGroups';
import { useDashboardStore } from './state/useDashboardStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,
    },
  },
});

function DashboardContent() {
  const { selected, setSelected, addNotification } = useDashboardStore((state) => ({
    selected: state.selected,
    setSelected: state.setSelected,
    addNotification: state.addNotification,
  }));

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">财务对账中心</h1>
              <p className="text-sm text-gray-500 mt-1">
                流水管理 · 差异对账 · 凭证附件
              </p>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={() =>
                  addNotification({
                    type: 'info',
                    message: '欢迎使用财务对账系统',
                  })
                }
                className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                测试通知
              </button>
              {selected && (
                <div className="text-sm text-gray-600">
                  已选择: <span className="font-medium">{selected}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <StatCard
            title="待处理差异"
            value="12"
            change="+3"
            trend="up"
            color="yellow"
          />
          <StatCard
            title="已处理"
            value="48"
            change="+8"
            trend="up"
            color="green"
          />
          <StatCard
            title="已忽略"
            value="5"
            change="-2"
            trend="down"
            color="gray"
          />
          <StatCard
            title="已复核"
            value="156"
            change="+12"
            trend="up"
            color="blue"
          />
        </div>

        <FilterBar />

        <div className="mt-6">
          <DifferenceGroups />
        </div>
      </main>

      <footer className="bg-white border-t mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <p className="text-center text-sm text-gray-500">
            财务对账系统 © 2024 | 流水 · 差异 · 附件
          </p>
        </div>
      </footer>
    </div>
  );
}

interface StatCardProps {
  title: string;
  value: string;
  change: string;
  trend: 'up' | 'down';
  color: 'yellow' | 'green' | 'gray' | 'blue';
}

function StatCard({ title, value, change, trend, color }: StatCardProps) {
  const colorClasses = {
    yellow: 'bg-yellow-50 border-yellow-200',
    green: 'bg-green-50 border-green-200',
    gray: 'bg-gray-50 border-gray-200',
    blue: 'bg-blue-50 border-blue-200',
  };

  const trendClasses = {
    up: 'text-green-600',
    down: 'text-red-600',
  };

  return (
    <div className={`p-4 rounded-lg border ${colorClasses[color]}`}>
      <h3 className="text-sm font-medium text-gray-600">{title}</h3>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-2xl font-bold text-gray-900">{value}</span>
        <span className={`text-sm font-medium ${trendClasses[trend]}`}>
          {trend === 'up' ? '↑' : '↓'} {change}
        </span>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <DashboardContent />
      <NotificationContainer />
      <AttachmentPreviewModal />
      <BatchProcessModal />
    </QueryClientProvider>
  );
}
