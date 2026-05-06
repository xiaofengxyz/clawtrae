import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getAuditLogs } from "../api/audit";
import { AuditEntity, AuditLog } from "../types/audit";
import { AuditDiffViewer } from "./AuditDiffViewer";
import { EmptyState } from "./EmptyState";
import {
  Filter,
  Clock,
  User,
  FileText,
  AlertTriangle,
  Shield,
} from "lucide-react";

const entityLabels: Record<AuditEntity, string> = {
  schedule: "调度单",
  inventory: "库存异常",
  permission: "权限配置",
};

const entityIcons: Record<AuditEntity, React.ReactNode> = {
  schedule: <FileText className="w-4 h-4" />,
  inventory: <AlertTriangle className="w-4 h-4" />,
  permission: <Shield className="w-4 h-4" />,
};

export function AuditLogList() {
  const [selectedEntity, setSelectedEntity] = useState<AuditEntity | "all">(
    "all"
  );
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["auditLogs", selectedEntity],
    queryFn: () =>
      getAuditLogs(selectedEntity === "all" ? undefined : selectedEntity),
  });

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
  };

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/4 mb-6" />
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 bg-gray-200 rounded" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    const errorMessage =
      (error as Error).message === "Permission denied"
        ? "您没有权限查看审计日志"
        : "加载审计日志时出错";
    return (
      <div className="p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <h3 className="text-red-800 font-medium">加载失败</h3>
          <p className="text-red-600 mt-1">{errorMessage}</p>
        </div>
      </div>
    );
  }

  if (!data || data.items.length === 0) {
    return (
      <div className="p-6">
        <div className="flex items-center gap-2 mb-6">
          <h2 className="text-xl font-semibold">审计日志</h2>
        </div>
        <EmptyState label="暂无审计日志" />
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">审计日志</h2>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-500" />
          <select
            value={selectedEntity}
            onChange={(e) =>
              setSelectedEntity(e.target.value as AuditEntity | "all")
            }
            className="border border-gray-300 rounded-md px-3 py-1.5 text-sm"
          >
            <option value="all">全部实体</option>
            <option value="schedule">调度单</option>
            <option value="inventory">库存异常</option>
            <option value="permission">权限配置</option>
          </select>
        </div>
      </div>

      <div className="space-y-4">
        {data.items.map((log) => (
          <div
            key={log.id}
            className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 cursor-pointer transition-colors"
            onClick={() => setSelectedLogId(log.id)}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-full ${
                    log.action === "create"
                      ? "bg-green-100 text-green-700"
                      : log.action === "update"
                      ? "bg-blue-100 text-blue-700"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {entityIcons[log.entityType]}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">
                      {entityLabels[log.entityType]}
                    </span>
                    <span className="text-sm bg-gray-100 px-2 py-0.5 rounded">
                      {log.action === "create"
                        ? "创建"
                        : log.action === "update"
                        ? "更新"
                        : "删除"}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 mt-1 text-sm text-gray-500">
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5" />
                      {log.operator.name} ({log.operator.role})
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(log.timestamp).toLocaleString("zh-CN")}
                    </span>
                  </div>
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleCopyId(log.id);
                }}
                className="text-xs text-gray-500 hover:text-blue-600 transition-colors"
              >
                复制 ID
              </button>
            </div>
            {log.changes.length > 0 && (
              <div className="mt-3 text-sm text-gray-600">
                变更字段: {log.changes.map((c) => c.field).join(", ")}
              </div>
            )}
          </div>
        ))}
      </div>

      {selectedLogId && (
        <AuditDiffViewer
          logId={selectedLogId}
          onClose={() => setSelectedLogId(null)}
        />
      )}
    </div>
  );
}
