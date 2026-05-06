'use client';

import { useState, useEffect } from 'react';
import { ExportType, ExportStatus } from '@prisma/client';

interface ExportTask {
  id: string;
  userId: string;
  type: ExportType;
  status: ExportStatus;
  filters: Record<string, any>;
  fileName: string | null;
  fileUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

const typeLabels: Record<ExportType, string> = {
  BILLING: '账单数据',
  TICKET: '工单数据',
  FULFILLMENT: '履约数据',
};

const statusLabels: Record<ExportStatus, string> = {
  PENDING: '等待中',
  PROCESSING: '处理中',
  COMPLETED: '已完成',
  FAILED: '失败',
};

const statusColors: Record<ExportStatus, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  PROCESSING: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-800',
};

export default function ExportCenter() {
  const [tasks, setTasks] = useState<ExportTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState<ExportType>('BILLING');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    fetchTasks();
    const interval = setInterval(fetchTasks, 5000);
    return () => clearInterval(interval);
  }, []);

  async function fetchTasks() {
    try {
      const res = await fetch('/api/export');
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      setTasks(data.tasks);
    } catch (error) {
      console.error('Error fetching tasks:', error);
    } finally {
      setLoading(false);
    }
  }

  async function createExport() {
    setCreating(true);
    setMessage(null);
    try {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: selectedType,
          filters: { dateRange },
        }),
      });
      if (!res.ok) throw new Error('Failed to create export');
      const data = await res.json();
      setTasks([data.task, ...tasks]);
      setMessage({ text: '导出任务已创建', type: 'success' });
    } catch (error) {
      setMessage({ text: '创建导出任务失败', type: 'error' });
    } finally {
      setCreating(false);
    }
  }

  async function downloadExport(task: ExportTask) {
    if (task.status !== 'COMPLETED' || !task.fileUrl) return;
    window.location.href = task.fileUrl;
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">报表导出中心</h1>

      {message && (
        <div
          className={`mb-4 p-4 rounded ${
            message.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="bg-white p-6 rounded-lg shadow mb-6">
        <h2 className="text-lg font-semibold mb-4">创建导出任务</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium mb-1">数据类型</label>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as ExportType)}
              className="w-full border rounded px-3 py-2"
            >
              {Object.entries(typeLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">开始日期</label>
            <input
              type="date"
              value={dateRange.start}
              onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
              className="w-full border rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">结束日期</label>
            <input
              type="date"
              value={dateRange.end}
              onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
              className="w-full border rounded px-3 py-2"
            />
          </div>
        </div>
        <button
          onClick={createExport}
          disabled={creating}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {creating ? '创建中...' : '创建导出'}
        </button>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="p-4 border-b">
          <h2 className="text-lg font-semibold">历史任务</h2>
        </div>
        {loading ? (
          <div className="p-8 text-center text-gray-500">加载中...</div>
        ) : tasks.length === 0 ? (
          <div className="p-8 text-center text-gray-500">暂无导出任务</div>
        ) : (
          <div className="divide-y">
            {tasks.map((task) => (
              <div key={task.id} className="p-4 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-3">
                    <span className="font-medium">{typeLabels[task.type]}</span>
                    <span
                      className={`px-2 py-1 rounded text-xs font-medium ${statusColors[task.status]}`}
                    >
                      {statusLabels[task.status]}
                    </span>
                  </div>
                  <div className="text-sm text-gray-500 mt-1">
                    创建时间: {new Date(task.createdAt).toLocaleString()}
                  </div>
                  {task.errorMessage && (
                    <div className="text-sm text-red-600 mt-1">{task.errorMessage}</div>
                  )}
                </div>
                {task.status === 'COMPLETED' && task.fileUrl && (
                  <button
                    onClick={() => downloadExport(task)}
                    className="bg-green-600 text-white px-3 py-1.5 rounded text-sm hover:bg-green-700"
                  >
                    下载
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
