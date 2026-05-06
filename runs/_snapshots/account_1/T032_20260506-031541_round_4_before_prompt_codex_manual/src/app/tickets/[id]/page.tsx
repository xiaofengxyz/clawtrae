import Link from "next/link";
import { notFound } from "next/navigation";
import { getTicketById } from "@/lib/ticket-actions";
import { SlaCountdown } from "@/components/SlaCountdown";
import { AddReplyForm } from "@/components/AddReplyForm";
import { AddInternalNoteForm } from "@/components/AddInternalNoteForm";
import { getPriorityColor, canViewAllNotesForTicket } from "@/lib/tickets";

export default async function TicketDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const ticket = await getTicketById(params.id);

  if (!ticket) {
    notFound();
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "OPEN":
        return "待处理";
      case "IN_PROGRESS":
        return "处理中";
      case "RESOLVED":
        return "已解决";
      case "CLOSED":
        return "已关闭";
      case "PAUSED":
        return "已暂停";
      default:
        return status;
    }
  };

  const getPriorityLabel = (priority: string) => {
    switch (priority) {
      case "URGENT":
        return "紧急";
      case "HIGH":
        return "高";
      case "MEDIUM":
        return "中";
      case "LOW":
        return "低";
      default:
        return priority;
    }
  };

  const getEscalationActionLabel = (action: string) => {
    switch (action) {
      case "NOTIFY_TEAM":
        return "通知团队";
      case "ESCALATE_TO_MANAGER":
        return "升级给经理";
      case "CHANGE_PRIORITY":
        return "调整优先级";
      default:
        return action;
    }
  };

  const currentUserRole = "PARTNER";
  const currentUserTeamId = "team-1";
  const showInternalNotes = canViewAllNotesForTicket(currentUserRole, currentUserTeamId, ticket.teamId);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <Link
            href="/tickets"
            className="inline-flex items-center text-sm text-gray-500 hover:text-gray-700"
          >
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            返回工单列表
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white shadow-sm rounded-lg p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">{ticket.title}</h1>
                  <p className="text-gray-500 mt-1">ID: {ticket.id}</p>
                </div>
                <SlaCountdown
                  initialTimeRemaining={ticket.slaTimeRemaining}
                  initialStatus={ticket.slaStatus}
                  deadline={ticket.slaDeadline}
                  ticketStatus={ticket.status}
                />
              </div>

              <div className="flex flex-wrap gap-4 mb-6">
                <div className="flex items-center">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium text-white mr-2">
                    <span className={`w-2 h-2 rounded-full mr-1.5 ${getPriorityColor(ticket.priority)}`}></span>
                    {getPriorityLabel(ticket.priority)}
                  </span>
                  <span className="text-sm text-gray-600">{getStatusLabel(ticket.status)}</span>
                </div>
              </div>

              <div className="border-t border-gray-200 pt-4">
                <h3 className="text-sm font-medium text-gray-900 mb-2">问题描述</h3>
                <p className="text-gray-700">{ticket.description}</p>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-500">客户:</span>
                  <span className="ml-2 text-gray-900">{ticket.customerName}</span>
                </div>
                <div>
                  <span className="text-gray-500">负责人:</span>
                  <span className="ml-2 text-gray-900">{ticket.assigneeName || "未分配"}</span>
                </div>
                <div>
                  <span className="text-gray-500">创建时间:</span>
                  <span className="ml-2 text-gray-900">{ticket.createdAt.toLocaleString("zh-CN")}</span>
                </div>
                <div>
                  <span className="text-gray-500">更新时间:</span>
                  <span className="ml-2 text-gray-900">{ticket.updatedAt.toLocaleString("zh-CN")}</span>
                </div>
              </div>
            </div>

            {ticket.escalations.length > 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <h3 className="text-sm font-medium text-yellow-800 mb-3 flex items-center">
                  <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  SLA 升级记录
                </h3>
                <div className="space-y-2">
                  {ticket.escalations.map((escalation) => (
                    <div key={escalation.id} className="text-sm text-yellow-800">
                      <span className="font-medium">{escalation.triggeredAt.toLocaleString("zh-CN")}</span>
                      <span className="mx-2">-</span>
                      <span>{getEscalationActionLabel(escalation.action)}</span>
                      <span className="mx-2">:</span>
                      <span>{escalation.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white shadow-sm rounded-lg p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">客户可见回复</h3>
              <div className="space-y-4 mb-6">
                {ticket.replies.map((reply) => (
                  <div key={reply.id} className="border-l-4 border-blue-300 pl-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-900">{reply.authorName}</span>
                      <span className="text-sm text-gray-500">{reply.createdAt.toLocaleString("zh-CN")}</span>
                    </div>
                    <p className="mt-1 text-gray-700">{reply.content}</p>
                    {!reply.isVisibleToCustomer && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800 mt-2">
                        仅内部可见
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <AddReplyForm ticketId={ticket.id} />
            </div>

            {showInternalNotes && (
              <div className="bg-white shadow-sm rounded-lg p-6 border-l-4 border-orange-400">
                <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
                  <svg className="w-5 h-5 mr-2 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  内部备注 (仅团队可见)
                </h3>
                <div className="space-y-4 mb-6">
                  {ticket.notes.map((note) => (
                    <div key={note.id} className="bg-orange-50 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-gray-900">{note.authorName}</span>
                        <span className="text-sm text-gray-500">{note.createdAt.toLocaleString("zh-CN")}</span>
                      </div>
                      <p className="mt-1 text-gray-700">{note.content}</p>
                    </div>
                  ))}
                </div>
                <AddInternalNoteForm ticketId={ticket.id} />
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="bg-white shadow-sm rounded-lg p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">快速操作</h3>
              <div className="space-y-2">
                <button className="w-full inline-flex justify-center items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500">
                  编辑工单
                </button>
                <button className="w-full inline-flex justify-center items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500">
                  分配负责人
                </button>
                <button className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500">
                  标记为已解决
                </button>
              </div>
            </div>

            <div className="bg-white shadow-sm rounded-lg p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">SLA 进度</h3>
              <div className="mb-4">
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-500">已用时间</span>
                  <span className="font-medium">{Math.round(ticket.slaPercentComplete)}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${
                      ticket.slaStatus === "BREACHED"
                        ? "bg-red-500"
                        : ticket.slaStatus === "WARNING"
                        ? "bg-yellow-500"
                        : "bg-green-500"
                    }`}
                    style={{ width: `${Math.min(ticket.slaPercentComplete, 100)}%` }}
                  ></div>
                </div>
              </div>
              <div className="text-sm text-gray-500">
                <p>截止时间: {ticket.slaDeadline.toLocaleString("zh-CN")}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
