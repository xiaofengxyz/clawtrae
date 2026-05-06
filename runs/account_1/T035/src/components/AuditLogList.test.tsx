import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuditLogList } from "./AuditLogList";
import * as auditApi from "../api/audit";
import { AuditLog } from "../types/audit";

vi.mock("../api/audit");

const mockAuditLogs: AuditLog[] = [
  {
    id: "log-1",
    entityType: "schedule",
    entityId: "schedule-1",
    action: "create",
    operator: { id: "user-1", name: "张三", role: "管理员" },
    timestamp: "2024-01-01T10:00:00Z",
    changes: [{ field: "name", oldValue: null, newValue: "新调度单" }],
    before: {},
    after: { name: "新调度单" },
  },
  {
    id: "log-2",
    entityType: "inventory",
    entityId: "inventory-1",
    action: "update",
    operator: { id: "user-2", name: "李四", role: "操作员" },
    timestamp: "2024-01-02T14:00:00Z",
    changes: [{ field: "quantity", oldValue: 10, newValue: 20 }],
    before: { quantity: 10 },
    after: { quantity: 20 },
  },
  {
    id: "log-3",
    entityType: "permission",
    entityId: "permission-1",
    action: "delete",
    operator: { id: "user-1", name: "张三", role: "管理员" },
    timestamp: "2024-01-03T09:00:00Z",
    changes: [],
    before: { role: "admin" },
    after: {},
  },
];

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return Wrapper;
};

describe("AuditLogList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("筛选刷新功能", () => {
    it("应该加载并显示所有审计日志", async () => {
      vi.mocked(auditApi.getAuditLogs).mockResolvedValueOnce({
        items: mockAuditLogs,
        total: 3,
        page: 1,
        pageSize: 20,
      });

      render(<AuditLogList />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByText("审计日志")).toBeInTheDocument();
      });

      expect(screen.getByText("张三")).toBeInTheDocument();
      expect(screen.getByText("李四")).toBeInTheDocument();
      expect(auditApi.getAuditLogs).toHaveBeenCalledWith(undefined);
    });

    it("应该根据实体类型筛选审计日志", async () => {
      vi.mocked(auditApi.getAuditLogs).mockImplementation(async (entityType) => {
        const filtered = entityType
          ? mockAuditLogs.filter((log) => log.entityType === entityType)
          : mockAuditLogs;
        return {
          items: filtered,
          total: filtered.length,
          page: 1,
          pageSize: 20,
        };
      });

      render(<AuditLogList />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByText("审计日志")).toBeInTheDocument();
      });

      const select = screen.getByRole("combobox");
      fireEvent.change(select, { target: { value: "schedule" } });

      await waitFor(() => {
        expect(auditApi.getAuditLogs).toHaveBeenCalledWith("schedule");
      });

      fireEvent.change(select, { target: { value: "inventory" } });
      await waitFor(() => {
        expect(auditApi.getAuditLogs).toHaveBeenCalledWith("inventory");
      });

      fireEvent.change(select, { target: { value: "permission" } });
      await waitFor(() => {
        expect(auditApi.getAuditLogs).toHaveBeenCalledWith("permission");
      });

      fireEvent.change(select, { target: { value: "all" } });
      await waitFor(() => {
        expect(auditApi.getAuditLogs).toHaveBeenCalledWith(undefined);
      });
    });

    it("应该在选择筛选器时刷新数据", async () => {
      const getAuditLogsSpy = vi
        .mocked(auditApi.getAuditLogs)
        .mockResolvedValueOnce({
          items: mockAuditLogs,
          total: 3,
          page: 1,
          pageSize: 20,
        })
        .mockResolvedValueOnce({
          items: mockAuditLogs.slice(0, 1),
          total: 1,
          page: 1,
          pageSize: 20,
        });

      render(<AuditLogList />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(getAuditLogsSpy).toHaveBeenCalledTimes(1);
      });

      const select = screen.getByRole("combobox");
      fireEvent.change(select, { target: { value: "schedule" } });

      await waitFor(() => {
        expect(getAuditLogsSpy).toHaveBeenCalledTimes(2);
        expect(getAuditLogsSpy).toHaveBeenLastCalledWith("schedule");
      });
    });
  });

  describe("权限禁用", () => {
    it("应该显示权限不足的错误信息", async () => {
      vi.mocked(auditApi.getAuditLogs).mockRejectedValueOnce(new Error("Permission denied"));

      render(<AuditLogList />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByText("您没有权限查看审计日志")).toBeInTheDocument();
      });
    });

    it("应该显示通用加载失败信息", async () => {
      vi.mocked(auditApi.getAuditLogs).mockRejectedValueOnce(new Error("Network error"));

      render(<AuditLogList />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByText("加载审计日志时出错")).toBeInTheDocument();
      });
    });
  });

  it("应该点击日志项打开 diff 查看器", async () => {
    vi.mocked(auditApi.getAuditLogs).mockResolvedValueOnce({
      items: mockAuditLogs,
      total: 3,
      page: 1,
      pageSize: 20,
    });
    vi.mocked(auditApi.getAuditLogById).mockResolvedValueOnce(mockAuditLogs[0]);

    render(<AuditLogList />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText("张三")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("张三").closest("div")!);

    await waitFor(() => {
      expect(screen.getByText("审计日志详情")).toBeInTheDocument();
    });
  });

  it("应该复制日志 ID", async () => {
    vi.mocked(auditApi.getAuditLogs).mockResolvedValueOnce({
      items: mockAuditLogs,
      total: 3,
      page: 1,
      pageSize: 20,
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<AuditLogList />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText("复制 ID")).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByText("复制 ID")[0]);
    expect(writeText).toHaveBeenCalledWith("log-1");
  });

  it("应该显示空状态", async () => {
    vi.mocked(auditApi.getAuditLogs).mockResolvedValueOnce({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
    });

    render(<AuditLogList />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText("暂无审计日志")).toBeInTheDocument();
    });
  });
});
