import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './hooks/queryClient';
import {
  ErrorBoundary,
  DashboardStats,
  DifferencesByTypeChart,
  DifferencesBySeverityChart,
  DifferencesTrendChart,
  AttachmentPreviewModal,
} from './components';
import { useSelectionStore, useUIStore } from './state';

function DashboardContent() {
  const { previewAttachment, closePreview } = useSelectionStore();
  const { notification, hideNotification } = useUIStore();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <h1 className="text-2xl font-bold text-gray-900">财务对账系统</h1>
          <p className="text-gray-500 text-sm mt-1">流水、对账差异、凭证附件管理</p>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <DashboardStats />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <DifferencesByTypeChart />
          <DifferencesBySeverityChart />
        </div>

        <div className="mb-6">
          <DifferencesTrendChart />
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">系统架构说明</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="border border-gray-100 rounded-lg p-4">
              <h3 className="font-semibold text-blue-700 mb-2">📊 数据层</h3>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>• TanStack Query 缓存管理</li>
                <li>• 统一 API 客户端</li>
                <li>• Mock 数据支持</li>
                <li>• 类型安全的 hooks</li>
              </ul>
            </div>
            <div className="border border-gray-100 rounded-lg p-4">
              <h3 className="font-semibold text-green-700 mb-2">🔧 状态管理</h3>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>• Zustand Store 架构</li>
                <li>• 筛选状态管理</li>
                <li>• 选择状态管理</li>
                <li>• UI 状态管理</li>
              </ul>
            </div>
            <div className="border border-gray-100 rounded-lg p-4">
              <h3 className="font-semibold text-purple-700 mb-2">🛡️ 验证与错误处理</h3>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>• Zod Schema 验证</li>
                <li>• 类型守卫函数</li>
                <li>• 错误边界组件</li>
                <li>• 统一错误处理</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mt-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">功能模块</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="p-4 bg-blue-50 rounded-lg">
              <h3 className="font-semibold text-blue-800 mb-2">差异分组</h3>
              <p className="text-sm text-blue-600">
                支持按类型、严重程度、状态、金额范围分组，自动分组和手动分组
              </p>
            </div>
            <div className="p-4 bg-green-50 rounded-lg">
              <h3 className="font-semibold text-green-800 mb-2">附件预览</h3>
              <p className="text-sm text-green-600">
                支持图片、PDF、文本文件预览，上传验证，格式检测
              </p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg">
              <h3 className="font-semibold text-amber-800 mb-2">批量标记</h3>
              <p className="text-sm text-amber-600">
                按规则自动标记，手动选择标记，规则预览，试运行模式
              </p>
            </div>
          </div>
        </div>
      </main>

      {notification && (
        <div className="fixed bottom-4 right-4 z-50">
          <div className={`px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 ${
            notification.type === 'success' ? 'bg-green-500 text-white' :
            notification.type === 'error' ? 'bg-red-500 text-white' :
            notification.type === 'warning' ? 'bg-amber-500 text-white' :
            'bg-blue-500 text-white'
          }`}>
            <span>{notification.type === 'success' ? '✅' :
                   notification.type === 'error' ? '❌' :
                   notification.type === 'warning' ? '⚠️' : 'ℹ️'}</span>
            <div>
              <p className="font-semibold">{notification.title}</p>
              {notification.message && (
                <p className="text-sm opacity-90">{notification.message}</p>
              )}
            </div>
            <button
              onClick={hideNotification}
              className="ml-4 hover:opacity-75"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {previewAttachment && (
        <AttachmentPreviewModal
          attachment={previewAttachment}
          onClose={closePreview}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <DashboardContent />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
