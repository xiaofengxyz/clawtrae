import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useDashboardStore } from './state/useDashboardStore';
import { Toast } from './components/Toast';
import { AttachmentPreviewModal } from './components/AttachmentPreviewModal';
import { CreateGroupModal } from './components/CreateGroupModal';
import { DiffList } from './components/DiffList';
import { DiffGroupList } from './components/DiffGroupList';
import { ProcessingRuleList } from './components/ProcessingRuleList';
import { DashboardStats } from './components/DashboardStats';
import { Attachment, ReconciliationDiff } from './types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const tabs = [
  { id: 'dashboard' as const, label: '仪表板' },
  { id: 'diffs' as const, label: '差异列表' },
  { id: 'groups' as const, label: '差异分组' },
  { id: 'rules' as const, label: '处理规则' },
];

function DashboardContent() {
  const activeTab = useDashboardStore((s) => s.activeTab);
  const setActiveTab = useDashboardStore((s) => s.setActiveTab);
  const setDiffFilter = useDashboardStore((s) => s.setDiffFilter);
  const setIsCreateGroupModalOpen = useDashboardStore((s) => s.setIsCreateGroupModalOpen);
  const setCreateGroupDiffs = useDashboardStore((s) => s.setCreateGroupDiffs);
  const setPreviewAttachment = useDashboardStore((s) => s.setPreviewAttachment);
  const setIsPreviewModalOpen = useDashboardStore((s) => s.setIsPreviewModalOpen);
  const addToast = useDashboardStore((s) => s.addToast);

  const handlePreviewAttachment = (attachment: Attachment) => {
    setPreviewAttachment(attachment);
    setIsPreviewModalOpen(true);
  };

  const handleCreateGroup = (diffs: ReconciliationDiff[]) => {
    setCreateGroupDiffs(diffs);
    setIsCreateGroupModalOpen(true);
  };

  const handleViewGroupDiffs = (groupId: string) => {
    setDiffFilter({ groupId });
    setActiveTab('diffs');
    addToast({ type: 'info', message: '已切换到该分组的差异列表' });
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardStats onViewGroupDiffs={handleViewGroupDiffs} />;
      case 'diffs':
        return (
          <DiffList
            onPreviewAttachment={handlePreviewAttachment}
            onCreateGroup={handleCreateGroup}
          />
        );
      case 'groups':
        return <DiffGroupList onViewGroup={handleViewGroupDiffs} />;
      case 'rules':
        return <ProcessingRuleList />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white border-b shadow-sm">
        <div className="max-w-full mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-gray-900">财务对账系统</h1>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">2024年12月对账</span>
            </div>
          </div>
        </div>
        <div className="max-w-full mx-auto px-4">
          <nav className="flex gap-1 -mb-px">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === tab.id ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 overflow-hidden">
        {renderTabContent()}
      </main>

      <Toast />
      <AttachmentPreviewModal />
      <CreateGroupModal />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <DashboardContent />
    </QueryClientProvider>
  );
}
