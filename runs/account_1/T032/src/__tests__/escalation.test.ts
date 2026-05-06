import { describe, it, expect } from "vitest";
import { checkAndTriggerEscalations, executeEscalationAction } from "../lib/escalation-actions";
import type { TicketWithSla, EscalationRule, Escalation } from "../lib/tickets";

describe("升级规则触发测试", () => {
  const createMockTicket = (
    slaPolicyId: string,
    slaPercentComplete: number,
    id: string = "ticket-1"
  ): TicketWithSla => ({
    id,
    title: "测试工单",
    description: "测试描述",
    status: "OPEN",
    priority: "HIGH",
    customerId: "customer-1",
    assigneeId: null,
    teamId: "team-1",
    slaPolicyId,
    slaDeadline: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    slaStatus: "ON_TRACK",
    slaTimeRemaining: 3600000,
    slaPercentComplete,
    customerName: "测试客户",
    assigneeName: null,
    replyCount: 0,
    noteCount: 0,
  });

  const createMockRule = (
    slaPolicyId: string,
    triggerPercent: number,
    action: "NOTIFY_TEAM" | "ESCALATE_TO_MANAGER" | "CHANGE_PRIORITY" = "NOTIFY_TEAM",
    id: string = "rule-1"
  ): EscalationRule => ({
    id,
    slaPolicyId,
    triggerPercent,
    action,
    message: "测试升级消息",
    createdAt: new Date(),
  });

  it("SLA 百分比达到触发阈值时应触发升级", () => {
    const ticket = createMockTicket("policy-1", 60);
    const rules = [createMockRule("policy-1", 50)];

    const result = checkAndTriggerEscalations(ticket, rules);
    expect(result.length).toBeGreaterThan(0);
    expect(result[0].ruleId).toBe("rule-1");
  });

  it("SLA 百分比未达到触发阈值时不应触发升级", () => {
    const ticket = createMockTicket("policy-1", 40);
    const rules = [createMockRule("policy-1", 50)];

    const result = checkAndTriggerEscalations(ticket, rules);
    expect(result.length).toBe(0);
  });

  it("只触发与工单 SLA 策略匹配的规则", () => {
    const ticket = createMockTicket("policy-1", 60);
    const rules = [
      createMockRule("policy-1", 50, "NOTIFY_TEAM", "rule-1"),
      createMockRule("policy-2", 50, "NOTIFY_TEAM", "rule-2"),
    ];

    const result = checkAndTriggerEscalations(ticket, rules);
    expect(result.length).toBe(1);
    expect(result[0].ruleId).toBe("rule-1");
  });

  it("可以触发多个升级规则", () => {
    const ticket = createMockTicket("policy-1", 80);
    const rules = [
      createMockRule("policy-1", 50, "NOTIFY_TEAM", "rule-1"),
      createMockRule("policy-1", 75, "ESCALATE_TO_MANAGER", "rule-2"),
    ];

    const result = checkAndTriggerEscalations(ticket, rules);
    expect(result.length).toBe(2);
    expect(result.map((e) => e.ruleId)).toContain("rule-1");
    expect(result.map((e) => e.ruleId)).toContain("rule-2");
  });

  it("升级规则按触发百分比从小到大排序触发", () => {
    const ticket = createMockTicket("policy-1", 90);
    const rules = [
      createMockRule("policy-1", 75, "ESCALATE_TO_MANAGER", "rule-2"),
      createMockRule("policy-1", 50, "NOTIFY_TEAM", "rule-1"),
    ];

    const result = checkAndTriggerEscalations(ticket, rules);
    expect(result.length).toBe(2);
    expect(result[0].ruleId).toBe("rule-1");
    expect(result[1].ruleId).toBe("rule-2");
  });

  it("执行升级动作应创建通知任务", async () => {
    const escalation: Escalation = {
      id: "escalation-1",
      ticketId: "ticket-1",
      ruleId: "rule-1",
      triggeredAt: new Date(),
      action: "NOTIFY_TEAM",
      message: "测试升级",
    };

    const result = await executeEscalationAction(escalation);
    expect(result.success).toBe(true);
    expect(result.notificationTasks.length).toBeGreaterThan(0);
  });

  it("NOTIFY_TEAM 动作应设置正确的接收者类型", async () => {
    const escalation: Escalation = {
      id: "escalation-1",
      ticketId: "ticket-1",
      ruleId: "rule-1",
      triggeredAt: new Date(),
      action: "NOTIFY_TEAM",
      message: "测试升级",
    };

    const result = await executeEscalationAction(escalation);
    expect(result.notificationTasks[0].recipientType).toBe("TEAM");
  });

  it("ESCALATE_TO_MANAGER 动作应设置正确的接收者类型", async () => {
    const escalation: Escalation = {
      id: "escalation-1",
      ticketId: "ticket-1",
      ruleId: "rule-1",
      triggeredAt: new Date(),
      action: "ESCALATE_TO_MANAGER",
      message: "测试升级",
    };

    const result = await executeEscalationAction(escalation);
    expect(result.notificationTasks[0].recipientType).toBe("MANAGER");
  });

  it("CHANGE_PRIORITY 动作应设置正确的接收者类型", async () => {
    const escalation: Escalation = {
      id: "escalation-1",
      ticketId: "ticket-1",
      ruleId: "rule-1",
      triggeredAt: new Date(),
      action: "CHANGE_PRIORITY",
      message: "测试升级",
    };

    const result = await executeEscalationAction(escalation);
    expect(result.notificationTasks[0].recipientType).toBe("SYSTEM");
  });

  it("创建的通知任务状态应为 PENDING", async () => {
    const escalation: Escalation = {
      id: "escalation-1",
      ticketId: "ticket-1",
      ruleId: "rule-1",
      triggeredAt: new Date(),
      action: "NOTIFY_TEAM",
      message: "测试升级",
    };

    const result = await executeEscalationAction(escalation);
    expect(result.notificationTasks[0].status).toBe("PENDING");
  });
});
