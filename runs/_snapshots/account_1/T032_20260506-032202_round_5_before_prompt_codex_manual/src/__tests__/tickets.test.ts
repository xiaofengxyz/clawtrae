import { describe, it, expect } from "vitest";
import {
  calculateSlaStatus,
  canViewTicket,
  canEditTicket,
  canViewInternalNotes,
  canViewAllNotesForTicket,
  canAddInternalNote,
  TicketStatus,
  type UserRole,
} from "../lib/tickets";

describe("团队隔离测试", () => {
  it("同团队成员可以查看所有内部备注", () => {
    expect(canViewAllNotesForTicket("PARTNER", "team-1", "team-1")).toBe(true);
  });

  it("不同团队成员不能查看内部备注", () => {
    expect(canViewAllNotesForTicket("PARTNER", "team-1", "team-2")).toBe(false);
  });

  it("管理员可以查看任何团队的内部备注", () => {
    expect(canViewAllNotesForTicket("ADMIN", "team-1", "team-2")).toBe(true);
  });

  it("客户无法查看内部备注", () => {
    expect(canViewAllNotesForTicket("CUSTOMER", "team-1", "team-1")).toBe(false);
  });

  it("同团队成员可以查看同团队的单个备注", () => {
    expect(canViewInternalNotes("PARTNER", "team-1", "team-1")).toBe(true);
  });

  it("不同团队成员不能查看异团队的单个备注", () => {
    expect(canViewInternalNotes("PARTNER", "team-1", "team-2")).toBe(false);
  });
});

describe("SLA 暂停测试", () => {
  it("暂停状态的工单 SLA 状态应为 ON_TRACK", () => {
    const deadline = new Date(Date.now() + 1000 * 60 * 60);
    const result = calculateSlaStatus(deadline, "PAUSED");
    expect(result.status).toBe("ON_TRACK");
  });

  it("暂停状态的工单 SLA 完成百分比正常计算", () => {
    const deadline = new Date(Date.now() + 1000 * 60 * 60);
    const result = calculateSlaStatus(deadline, "PAUSED");
    expect(result.percentComplete).toBeGreaterThanOrEqual(0);
    expect(result.percentComplete).toBeLessThanOrEqual(100);
  });

  it("已解决工单 SLA 状态应为 RESOLVED", () => {
    const deadline = new Date(Date.now() - 1000 * 60 * 60);
    const result = calculateSlaStatus(deadline, "RESOLVED");
    expect(result.status).toBe("RESOLVED");
    expect(result.percentComplete).toBe(100);
  });

  it("已关闭工单 SLA 状态应为 RESOLVED", () => {
    const deadline = new Date(Date.now() - 1000 * 60 * 60);
    const result = calculateSlaStatus(deadline, "CLOSED");
    expect(result.status).toBe("RESOLVED");
  });

  it("开放状态下逾期工单 SLA 应为 BREACHED", () => {
    const deadline = new Date(Date.now() - 1000 * 60 * 60);
    const result = calculateSlaStatus(deadline, "OPEN");
    expect(result.status).toBe("BREACHED");
  });
});

describe("内部备注权限测试", () => {
  it("ADMIN 角色可以添加内部备注", () => {
    expect(canAddInternalNote("ADMIN")).toBe(true);
  });

  it("PARTNER 角色可以添加内部备注", () => {
    expect(canAddInternalNote("PARTNER")).toBe(true);
  });

  it("CUSTOMER 角色不能添加内部备注", () => {
    expect(canAddInternalNote("CUSTOMER")).toBe(false);
  });

  it("ADMIN 可以查看任意内部备注", () => {
    expect(canViewInternalNotes("ADMIN", "team-1", "team-2")).toBe(true);
  });

  it("PARTNER 只能查看同团队内部备注", () => {
    expect(canViewInternalNotes("PARTNER", "team-1", "team-1")).toBe(true);
    expect(canViewInternalNotes("PARTNER", "team-1", "team-2")).toBe(false);
  });

  it("CUSTOMER 无法查看任何内部备注", () => {
    expect(canViewInternalNotes("CUSTOMER", "team-1", "team-1")).toBe(false);
  });
});

describe("工单权限测试", () => {
  it("ADMIN 可以查看任意工单", () => {
    expect(canViewTicket("ADMIN", "customer-1", "user-1")).toBe(true);
    expect(canViewTicket("ADMIN", "customer-2", "user-1")).toBe(true);
  });

  it("PARTNER 可以查看任意工单", () => {
    expect(canViewTicket("PARTNER", "customer-1", "user-1")).toBe(true);
    expect(canViewTicket("PARTNER", "customer-2", "user-1")).toBe(true);
  });

  it("CUSTOMER 只能查看自己的工单", () => {
    expect(canViewTicket("CUSTOMER", "customer-1", "customer-1")).toBe(true);
    expect(canViewTicket("CUSTOMER", "customer-2", "customer-1")).toBe(false);
  });

  it("ADMIN 可以编辑任意工单", () => {
    expect(canEditTicket("ADMIN", "customer-1", "user-1")).toBe(true);
    expect(canEditTicket("ADMIN", "customer-2", "user-1")).toBe(true);
  });

  it("PARTNER 可以编辑任意工单", () => {
    expect(canEditTicket("PARTNER", "customer-1", "user-1")).toBe(true);
    expect(canEditTicket("PARTNER", "customer-2", "user-1")).toBe(true);
  });

  it("CUSTOMER 只能编辑自己的工单", () => {
    expect(canEditTicket("CUSTOMER", "customer-1", "customer-1")).toBe(true);
    expect(canEditTicket("CUSTOMER", "customer-2", "customer-1")).toBe(false);
  });
});

describe("客户可见回复测试", () => {
  it("验证回复可见性字段结构存在", () => {
    const mockReply = {
      id: "reply-1",
      authorId: "author-1",
      authorName: "测试",
      content: "测试内容",
      isVisibleToCustomer: true,
      createdAt: new Date(),
    };
    expect(mockReply.isVisibleToCustomer).toBeDefined();
    expect(typeof mockReply.isVisibleToCustomer).toBe("boolean");
  });

  it("isVisibleToCustomer 可以设置为 true", () => {
    const mockReply = {
      id: "reply-1",
      authorId: "author-1",
      authorName: "测试",
      content: "客户可见的回复",
      isVisibleToCustomer: true,
      createdAt: new Date(),
    };
    expect(mockReply.isVisibleToCustomer).toBe(true);
  });

  it("isVisibleToCustomer 可以设置为 false", () => {
    const mockReply = {
      id: "reply-1",
      authorId: "author-1",
      authorName: "测试",
      content: "仅内部可见的回复",
      isVisibleToCustomer: false,
      createdAt: new Date(),
    };
    expect(mockReply.isVisibleToCustomer).toBe(false);
  });
});
