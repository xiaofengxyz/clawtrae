"use client";

import { useState, useEffect } from "react";
import { getEscalationAudit, getNotificationTasks, getEscalationActionLabel, getNotificationStatusLabel, getNotificationStatusColor, sendNotificationTask } from "@/lib/escalation-actions";
import type { Escalation, NotificationTask } from "@/lib/tickets";

export default function EscalationAuditPage() {
  const [escalations, setEscalations] = useState<Escalation[]>([]);
  const [notificationTasks, setNotificationTasks] = useState<NotificationTask[]>([]);
  const [selectedEscalation, setSelectedEscalation] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"escalations" | "tasks">("escalations");

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const [escalationsData, tasksData] = await Promise.all([
      getEscalationAudit(),
      getNotificationTasks(),
    ]);
    setEscalations(escalationsData);
    setNotificationTasks(tasksData);
  }

  async function handleSendNotification(taskId: string) {
    try {
      await sendNotificationTask(taskId);
      loadData();
    } catch (error) {
      console.error("发送通知失败:", error);
    }
  }

  function formatDate(date: Date) {
    return new Date(date).toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">升级审计日志</h1>
        <p className="text-gray-600 mt-2">查看工单升级历史和通知任务</p>
      </div>

      <div className="mb-6 border-b border-gray-200">
        <nav className="flex space-x-8">
          <button
            onClick={() => setActiveTab("escalations")}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === "escalations"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            升级记录
          </button>
          <button
            onClick={() => setActiveTab("tasks")}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === "tasks"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            通知任务
          </button>
        </nav>
      </div>

      {activeTab === "escalations" ? (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  工单 ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  触发时间
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  执行动作
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  消息
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {escalations.map((escalation) => (
                <tr
                  key={escalation.id}
                  onClick={() => setSelectedEscalation(escalation.id)}
                  className={`cursor-pointer ${
                    selectedEscalation === escalation.id ? "bg-blue-50" : ""
                  }`}
                >
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {escalation.ticketId}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {formatDate(escalation.triggeredAt)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span className="px-2 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800">
                      {getEscalationActionLabel(escalation.action)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {escalation.message}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  任务 ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  接收方
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  状态
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  消息
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  创建时间
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {notificationTasks.map((task) => (
                <tr key={task.id}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {task.id}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {task.recipientType} {task.recipientId ? `(${task.recipientId})` : ""}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span
                      className={`px-2 py-1 rounded-full text-sm font-medium ${getNotificationStatusColor(
                        task.status
                      )}`}
                    >
                      {getNotificationStatusLabel(task.status)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600 max-w-xs truncate">
                    {task.message}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {formatDate(task.createdAt)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    {task.status === "PENDING" && (
                      <button
                        onClick={() => handleSendNotification(task.id)}
                        className="text-green-600 hover:text-green-900"
                      >
                        发送
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedEscalation && (
        <div className="mt-6 bg-white rounded-lg shadow p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold text-gray-900">
              相关通知任务
            </h2>
            <button
              onClick={() => setSelectedEscalation(null)}
              className="text-gray-500 hover:text-gray-700"
            >
              关闭
            </button>
          </div>
          <div className="border-t border-gray-200 pt-4">
            {notificationTasks
              .filter((task) => task.escalationId === selectedEscalation)
              .map((task) => (
                <div key={task.id} className="flex justify-between items-center py-3 border-b border-gray-100">
                  <div>
                    <p className="text-sm text-gray-900">{task.message}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      {getNotificationStatusLabel(task.status)} · {formatDate(task.createdAt)}
                    </p>
                  </div>
                  {task.status === "PENDING" && (
                    <button
                      onClick={() => handleSendNotification(task.id)}
                      className="px-3 py-1 text-sm bg-green-600 text-white rounded hover:bg-green-700"
                    >
                      发送
                    </button>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
