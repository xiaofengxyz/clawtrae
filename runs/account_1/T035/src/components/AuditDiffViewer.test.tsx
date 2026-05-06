import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuditDiffViewer } from "./AuditDiffViewer";
import * as auditApi from "../api/audit";
import { AuditLog } from "../types/audit";

vi.mock("../api/audit");

const mockAuditLog: AuditLog = {
  id: "log-123",
  entityType: "schedule",
  entityId: "entity-456",
  action: "update",
  operator: { id: "user-1", name: "张三", role: "管理员" },
  timestamp: "2024-01-01T12:00:00Z",
  changes: [
    { field: "name", oldValue: "旧名称", newValue: "新名称" },
    {
      field: "details",
      oldValue: { key1: "value1", key2: "value2" },
      newValue: { key1: "updated", key3: "new" },
    },
    { field: "status", oldValue: null, newValue: "active" },
  ],
  before: { name: "旧名称", status: null, details: { key1: "value1", key2: "value2" } },
  after: { name: "新名称", status: "active", details: { key1: "updated", key3: "new" } },
};

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return Wrapper;
};

describe("AuditDiffViewer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("字段级 diff 显示", () => {
    it("应该正确显示变更字段和新旧值", async () => {
      vi.mocked(auditApi.getAuditLogById).mockResolvedValueOnce(mockAuditLog);

      render(<AuditDiffViewer logId="log-123" onClose={() => {}} />, {
        wrapper: createWrapper(),
      });

      await waitFor(() => {
        expect(screen.getByText("name")).toBeInTheDocument();
        expect(screen.getByText("details")).toBeInTheDocument();
        expect(screen.getByText("status")).toBeInTheDocument();
      });

      expect(screen.getByText("旧名称")).toBeInTheDocument();
      expect(screen.getByText("新名称")).toBeInTheDocument();
    });

    it("应该正确显示 null/undefined 为空", async () => {
      vi.mocked(auditApi.getAuditLogById).mockResolvedValueOnce(mockAuditLog);

      render(<AuditDiffViewer logId="log-123" onClose={() => {}} />, {
        wrapper: createWrapper(),
      });

      await waitFor(() => {
        expect(screen.getAllByText("空")).toHaveLength(1);
      });
    });
  });

  describe("折叠展开功能", () => {
    it("应该允许展开和收起对象类型的字段", async () => {
      vi.mocked(auditApi.getAuditLogById).mockResolvedValueOnce(mockAuditLog);

      render(<AuditDiffViewer logId="log-123" onClose={() => {}} />, {
        wrapper: createWrapper(),
      });

      await waitFor(() => {
        expect(screen.getByText("details")).toBeInTheDocument();
      });

      const detailsHeader = screen.getByText("details").closest("div");
      expect(detailsHeader).toBeInTheDocument();
      if (detailsHeader) {
        fireEvent.click(detailsHeader);
      }
    });

    it("应该允许展开和收起完整数据", async () => {
      vi.mocked(auditApi.getAuditLogById).mockResolvedValueOnce(mockAuditLog);

      render(<AuditDiffViewer logId="log-123" onClose={() => {}} />, {
        wrapper: createWrapper(),
      });

      await waitFor(() => {
        expect(screen.getByText("完整变更前数据")).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText("完整变更前数据"));
      expect(screen.getByText("旧名称")).toBeInTheDocument();

      fireEvent.click(screen.getByText("完整变更后数据"));
      expect(screen.getByText("新名称")).toBeInTheDocument();
    });
  });

  describe("复制功能", () => {
    it("应该成功复制 log ID", async () => {
      vi.mocked(auditApi.getAuditLogById).mockResolvedValueOnce(mockAuditLog);
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, { clipboard: { writeText } });

      render(<AuditDiffViewer logId="log-123" onClose={() => {}} />, {
        wrapper: createWrapper(),
      });

      await waitFor(() => {
        expect(screen.getByText("log-123")).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText("log-123"));

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledWith("log-123");
        expect(screen.getByText("已复制")).toBeInTheDocument();
      });
    });

    it("应该处理复制失败", async () => {
      vi.mocked(auditApi.getAuditLogById).mockResolvedValueOnce(mockAuditLog);
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      const writeText = vi.fn().mockRejectedValue(new Error("Copy failed"));
      Object.assign(navigator, { clipboard: { writeText } });

      render(<AuditDiffViewer logId="log-123" onClose={() => {}} />, {
        wrapper: createWrapper(),
      });

      await waitFor(() => {
        expect(screen.getByText("log-123")).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText("log-123"));

      await waitFor(() => {
        expect(consoleError).toHaveBeenCalledWith("复制失败:", expect.any(Error));
      });

      consoleError.mockRestore();
    });
  });

  describe("权限禁用", () => {
    it("应该显示权限不足的错误信息", async () => {
      vi.mocked(auditApi.getAuditLogById).mockRejectedValueOnce(new Error("Permission denied"));

      render(<AuditDiffViewer logId="log-123" onClose={() => {}} />, {
        wrapper: createWrapper(),
      });

      await waitFor(() => {
        expect(screen.getByText("您没有权限查看此审计日志详情")).toBeInTheDocument();
      });
    });

    it("应该显示通用加载失败信息", async () => {
      vi.mocked(auditApi.getAuditLogById).mockRejectedValueOnce(new Error("Network error"));

      render(<AuditDiffViewer logId="log-123" onClose={() => {}} />, {
        wrapper: createWrapper(),
      });

      await waitFor(() => {
        expect(screen.getByText("无法加载审计日志详情")).toBeInTheDocument();
      });
    });
  });

  it("应该调用 onClose 关闭按钮", async () => {
    vi.mocked(auditApi.getAuditLogById).mockResolvedValueOnce(mockAuditLog);
    const onClose = vi.fn();

    render(<AuditDiffViewer logId="log-123" onClose={onClose} />, {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /close/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(onClose).toHaveBeenCalled();
  });
});
