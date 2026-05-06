"use server";

import {
  CreateEscalationRuleSchema,
  UpdateEscalationRuleSchema,
  type CreateEscalationRuleInput,
  type UpdateEscalationRuleInput,
  type EscalationRule,
  type Escalation,
  type NotificationTask,
  type TicketWithSla,
  type SlaPolicy,
  type EscalationAction,
  type NotificationStatus,
  type CurrentUser,
  PermissionCheck,
  AppError,
} from "./tickets";

function getCurrentUser(): CurrentUser {
  return {
    id: "current-user-id",
    role: "PARTNER",
    teamId: "team-1",
  };
}

export async function getEscalationRules(): Promise<EscalationRule[]> {
  const user = getCurrentUser();
  
  if (!PermissionCheck.canManageEscalations(user)) {
    throw new AppError("FORBIDDEN", "无权访问升级规则");
  }

  const mockRules: EscalationRule[] = [
    {
      id: "rule-1",
      slaPolicyId: "policy-1",
      triggerPercent: 50,
      action: "NOTIFY_TEAM",
      message: "紧急工单已超过 50% SLA 时间，请关注",
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    },
    {
      id: "rule-2",
      slaPolicyId: "policy-1",
      triggerPercent: 75,
      action: "ESCALATE_TO_MANAGER",
      message: "紧急工单已超过 75% SLA 时间，请升级至管理层",
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    },
    {
      id: "rule-3",
      slaPolicyId: "policy-2",
      triggerPercent: 50,
      action: "NOTIFY_TEAM",
      message: "高优先级工单已超过 50% SLA 时间",
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    },
    {
      id: "rule-4",
      slaPolicyId: "policy-2",
      triggerPercent: 80,
      action: "CHANGE_PRIORITY",
      message: "高优先级工单已超过 80% SLA 时间，自动升级为紧急",
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    },
  ];

  return mockRules;
}

export async function getEscalationRulesBySlaPolicy(slaPolicyId: string): Promise<EscalationRule[]> {
  const allRules = await getEscalationRules();
  return allRules.filter(rule => rule.slaPolicyId === slaPolicyId);
}

export async function createEscalationRule(input: CreateEscalationRuleInput) {
  const user = getCurrentUser();
  
  if (!PermissionCheck.canManageEscalations(user)) {
    throw new AppError("FORBIDDEN", "无权创建升级规则");
  }

  const validated = CreateEscalationRuleSchema.parse(input);
  
  const newRule: EscalationRule = {
    id: `rule-${Date.now()}`,
    slaPolicyId: validated.slaPolicyId,
    triggerPercent: validated.triggerPercent,
    action: validated.action,
    message: validated.message,
    createdAt: new Date(),
  };

  return { success: true, rule: newRule, message: "升级规则创建成功" };
}

export async function updateEscalationRule(ruleId: string, input: UpdateEscalationRuleInput) {
  const user = getCurrentUser();
  
  if (!PermissionCheck.canManageEscalations(user)) {
    throw new AppError("FORBIDDEN", "无权更新升级规则");
  }

  const validated = UpdateEscalationRuleSchema.parse(input);
  
  return { success: true, message: "升级规则更新成功" };
}

export async function deleteEscalationRule(ruleId: string) {
  const user = getCurrentUser();
  
  if (!PermissionCheck.canManageEscalations(user)) {
    throw new AppError("FORBIDDEN", "无权删除升级规则");
  }

  return { success: true, message: "升级规则删除成功" };
}

export async function getEscalationAudit(ticketId?: string): Promise<Escalation[]> {
  const user = getCurrentUser();
  
  if (!PermissionCheck.canManageEscalations(user)) {
    throw new AppError("FORBIDDEN", "无权访问升级审计");
  }

  const mockEscalations: Escalation[] = [
    {
      id: "escalation-1",
      ticketId: "ticket-1",
      ruleId: "rule-2",
      triggeredAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      action: "NOTIFY_TEAM",
      message: "工单已超过 75% SLA 时间，已通知团队",
    },
    {
      id: "escalation-2",
      ticketId: "ticket-3",
      ruleId: "rule-1",
      triggeredAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
      action: "ESCALATE_TO_MANAGER",
      message: "紧急工单已超过 50% SLA 时间，已升级至管理层",
    },
    {
      id: "escalation-3",
      ticketId: "ticket-3",
      ruleId: "rule-2",
      triggeredAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      action: "NOTIFY_TEAM",
      message: "紧急工单已超过 75% SLA 时间，请关注",
    },
  ];

  if (ticketId) {
    return mockEscalations.filter(e => e.ticketId === ticketId);
  }

  return mockEscalations;
}

export async function getNotificationTasks(escalationId?: string): Promise<NotificationTask[]> {
  const user = getCurrentUser();
  
  if (!PermissionCheck.canManageEscalations(user)) {
    throw new AppError("FORBIDDEN", "无权访问通知任务");
  }

  const mockTasks: NotificationTask[] = [
    {
      id: "task-1",
      escalationId: "escalation-1",
      recipientType: "TEAM",
      recipientId: "team-1",
      status: "SENT",
      message: "工单已超过 75% SLA 时间，请关注",
      sentAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    },
    {
      id: "task-2",
      escalationId: "escalation-2",
      recipientType: "MANAGER",
      recipientId: "manager-1",
      status: "SENT",
      message: "紧急工单已超过 50% SLA 时间，已升级至管理层",
      sentAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
      updatedAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
    },
    {
      id: "task-3",
      escalationId: "escalation-3",
      recipientType: "TEAM",
      recipientId: "team-2",
      status: "PENDING",
      message: "紧急工单已超过 75% SLA 时间，请关注",
      sentAt: null,
      createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      updatedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    },
  ];

  if (escalationId) {
    return mockTasks.filter(t => t.escalationId === escalationId);
  }

  return mockTasks;
}

export async function checkAndTriggerEscalations(ticket: TicketWithSla, rules: EscalationRule[]) {
  const triggeredEscalations: Escalation[] = [];
  
  const relevantRules = rules.filter(rule => rule.slaPolicyId === ticket.slaPolicyId);
  const sortedRules = relevantRules.sort((a, b) => a.triggerPercent - b.triggerPercent);

  for (const rule of sortedRules) {
    if (ticket.slaPercentComplete >= rule.triggerPercent) {
      const escalation: Escalation = {
        id: `escalation-${Date.now()}-${rule.id}`,
        ticketId: ticket.id,
        ruleId: rule.id,
        triggeredAt: new Date(),
        action: rule.action,
        message: rule.message,
      };
      triggeredEscalations.push(escalation);
    }
  }

  return triggeredEscalations;
}

export async function executeEscalationAction(escalation: Escalation) {
  const notificationTasks: NotificationTask[] = [];

  let recipientType = "TEAM";
  let recipientId = null;

  switch (escalation.action) {
    case "NOTIFY_TEAM":
      recipientType = "TEAM";
      break;
    case "ESCALATE_TO_MANAGER":
      recipientType = "MANAGER";
      break;
    case "CHANGE_PRIORITY":
      recipientType = "SYSTEM";
      break;
  }

  const task: NotificationTask = {
    id: `task-${Date.now()}`,
    escalationId: escalation.id,
    recipientType,
    recipientId,
    status: "PENDING",
    message: escalation.message,
    sentAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  notificationTasks.push(task);

  return { success: true, notificationTasks };
}

export async function sendNotificationTask(taskId: string) {
  const tasks = await getNotificationTasks();
  const task = tasks.find(t => t.id === taskId);
  
  if (!task) {
    throw new AppError("NOT_FOUND", "通知任务不存在");
  }

  return { success: true, message: "通知发送成功" };
}

export function getEscalationActionLabel(action: EscalationAction): string {
  const labels: Record<EscalationAction, string> = {
    NOTIFY_TEAM: "通知团队",
    ESCALATE_TO_MANAGER: "升级至管理层",
    CHANGE_PRIORITY: "更改优先级",
  };
  return labels[action] || action;
}

export function getNotificationStatusLabel(status: NotificationStatus): string {
  const labels: Record<NotificationStatus, string> = {
    PENDING: "待发送",
    SENT: "已发送",
    FAILED: "发送失败",
    CANCELLED: "已取消",
  };
  return labels[status] || status;
}

export function getNotificationStatusColor(status: NotificationStatus): string {
  switch (status) {
    case "SENT":
      return "text-green-600 bg-green-50";
    case "FAILED":
      return "text-red-600 bg-red-50";
    case "PENDING":
      return "text-yellow-600 bg-yellow-50";
    case "CANCELLED":
      return "text-gray-600 bg-gray-50";
  }
}
