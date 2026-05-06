import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getAuditLogById } from "../api/audit";
import { X, Copy, ChevronDown, ChevronRight } from "lucide-react";

interface AuditDiffViewerProps {
  logId: string;
  onClose: () => void;
}

export function AuditDiffViewer({ logId, onClose }: AuditDiffViewerProps) {
  const [expandedFields, setExpandedFields] = useState<Set<string>>(
    new Set()
  );
  const [copied, setCopied] = useState(false);

  const { data: log, isLoading, error } = useQuery({
    queryKey: ["auditLog", logId],
    queryFn: () => getAuditLogById(logId),
  });

  const toggleField = (field: string) => {
    const newExpanded = new Set(expandedFields);
    if (newExpanded.has(field)) {
      newExpanded.delete(field);
    } else {
      newExpanded.add(field);
    }
    setExpandedFields(newExpanded);
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(logId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("复制失败:", err);
    }
  };

  const formatValue = (value: unknown) => {
    if (value === null || value === undefined) {
      return "空";
    }
    if (typeof value === "object") {
      return JSON.stringify(value, null, 2);
    }
    return String(value);
  };

  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-6 w-full max-w-2xl">
          <div className="animate-pulse">
            <div className="h-6 bg-gray-200 rounded w-1/3 mb-4" />
            <div className="h-4 bg-gray-200 rounded w-2/3 mb-2" />
            <div className="h-4 bg-gray-200 rounded w-1/2" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-6 w-full max-w-md">
          <h3 className="text-lg font-semibold text-red-600">加载失败</h3>
          <p className="text-gray-600 mt-2">
            {(error as Error).message === "Permission denied"
              ? "您没有权限查看此审计日志详情"
              : "无法加载审计日志详情"}
          </p>
          <button
            onClick={onClose}
            className="mt-4 px-4 py-2 bg-gray-100 rounded hover:bg-gray-200 transition-colors"
          >
            关闭
          </button>
        </div>
      </div>
    );
  }

  if (!log) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-semibold">审计日志详情</h3>
            <button
              onClick={handleCopyId}
              className="flex items-center gap-1 text-sm text-gray-600 hover:text-blue-600 transition-colors"
            >
              <Copy className="w-4 h-4" />
              <span>{copied ? "已复制" : logId}</span>
            </button>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b bg-gray-50">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-500">操作类型:</span>
              <span className="ml-2 font-medium">
                {log.action === "create"
                  ? "创建"
                  : log.action === "update"
                  ? "更新"
                  : "删除"}
              </span>
            </div>
            <div>
              <span className="text-gray-500">操作者:</span>
              <span className="ml-2 font-medium">
                {log.operator.name} ({log.operator.role})
              </span>
            </div>
            <div>
              <span className="text-gray-500">时间:</span>
              <span className="ml-2 font-medium">
                {new Date(log.timestamp).toLocaleString("zh-CN")}
              </span>
            </div>
            <div>
              <span className="text-gray-500">实体 ID:</span>
              <span className="ml-2 font-medium">{log.entityId}</span>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4">
          {log.changes.length === 0 ? (
            <div className="text-center text-gray-500 py-8">
              无变更字段
            </div>
          ) : (
            <div className="space-y-4">
              {log.changes.map((change) => {
                const isExpanded = expandedFields.has(change.field);
                const isObject =
                  typeof change.oldValue === "object" ||
                  typeof change.newValue === "object";

                return (
                  <div
                    key={change.field}
                    className="border border-gray-200 rounded-lg overflow-hidden"
                  >
                    <div
                      className="flex items-center justify-between p-3 bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors"
                      onClick={() => isObject && toggleField(change.field)}
                    >
                      <span className="font-medium">{change.field}</span>
                      {isObject && (
                        isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-px bg-gray-200">
                      <div className="bg-white p-3">
                        <div className="text-xs text-gray-500 mb-2">
                          变更前
                        </div>
                        <div
                          className={`font-mono text-sm ${
                            isObject && !isExpanded
                              ? "line-clamp-3"
                              : ""
                          }`}
                        >
                          <span className={change.oldValue === null || change.oldValue === undefined ? "text-gray-400" : "text-red-600"}>
                            {formatValue(change.oldValue)}
                          </span>
                        </div>
                      </div>
                      <div className="bg-white p-3">
                        <div className="text-xs text-gray-500 mb-2">
                          变更后
                        </div>
                        <div
                          className={`font-mono text-sm ${
                            isObject && !isExpanded
                              ? "line-clamp-3"
                              : ""
                          }`}
                        >
                          <span className={change.newValue === null || change.newValue === undefined ? "text-gray-400" : "text-green-600"}>
                            {formatValue(change.newValue)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-6 space-y-4">
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <div
                className="flex items-center justify-between p-3 bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors"
                onClick={() => toggleField("__full_before__")}
              >
                <span className="font-medium">完整变更前数据</span>
                {expandedFields.has("__full_before__") ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </div>
              {expandedFields.has("__full_before__") && (
                <div className="p-3 bg-white">
                  <pre className="font-mono text-sm text-gray-700 overflow-x-auto">
                    {JSON.stringify(log.before, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <div
                className="flex items-center justify-between p-3 bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors"
                onClick={() => toggleField("__full_after__")}
              >
                <span className="font-medium">完整变更后数据</span>
                {expandedFields.has("__full_after__") ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </div>
              {expandedFields.has("__full_after__") && (
                <div className="p-3 bg-white">
                  <pre className="font-mono text-sm text-gray-700 overflow-x-auto">
                    {JSON.stringify(log.after, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
