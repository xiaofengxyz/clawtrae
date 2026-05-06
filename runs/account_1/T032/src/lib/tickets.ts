import { z } from "zod";

export const TicketStatus = z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED", "PAUSED"]);
export type TicketStatus = z.infer<typeof TicketStatus>;

export const TicketPriority = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);
export type TicketPriority = z.infer<typeof TicketPriority>;

export const UserRole = z.enum(["ADMIN", "PARTNER", "CUSTOMER"]);
export type UserRole = z.infer<typeof UserRole>;

export const EscalationAction = z.enum(["NOTIFY_TEAM", "ESCALATE_TO_MANAGER", "CHANGE_PRIORITY"]);
export type EscalationAction = z.infer<typeof EscalationAction>;

export const NotificationStatus = z.enum(["PENDING", "SENT", "FAILED", "CANCELLED"]);
export type NotificationStatus = z.infer<typeof NotificationStatus>;

export const CreateTicketSchema = z.object({
  title: z.string().min(5, "标题至少需要5个字符"),
  description: z.string().min(10, "描述至少需要10个字符"),
  priority: TicketPriority,
  customerId: z.string(),
});

export type CreateTicketInput = z.infer<typeof CreateTicketSchema>;

export const UpdateTicketSchema = z.object({
  title: z.string().min(5).optional(),
  description: z.string().min(10).optional(),
  status: TicketStatus.optional(),
  priority: TicketPriority.optional(),
  assigneeId: z.string().optional().nullable(),
});

export type UpdateTicketInput = z.infer<typeof UpdateTicketSchema>;

export const CreateReplySchema = z.object({
  ticketId: z.string(),
  content: z.string().min(1, "回复内容不能为空"),
  isVisibleToCustomer: z.boolean().default(true),
});

export type CreateReplyInput = z.infer<typeof CreateReplySchema>;

export const CreateNoteSchema = z.object({
  ticketId: z.string(),
  content: z.string().min(1, "备注内容不能为空"),
});

export type CreateNoteInput = z.infer<typeof CreateNoteSchema>;

export type SlaStatus = "ON_TRACK" | "WARNING" | "BREACHED" | "RESOLVED";

export interface TicketWithSla {
  id: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  customerId: string;
  assigneeId: string | null;
  teamId: string;
  slaPolicyId: string;
  slaDeadline: Date;
  createdAt: Date;
  updatedAt: Date;
  slaStatus: SlaStatus;
  slaTimeRemaining: number;
  slaPercentComplete: number;
  customerName: string;
  assigneeName: string | null;
  replyCount: number;
  noteCount: number;
}

export interface TicketDetail extends TicketWithSla {
  replies: TicketReply[];
  notes: InternalNote[];
  escalations: Escalation[];
}

export interface TicketReply {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  isVisibleToCustomer: boolean;
  createdAt: Date;
}

export interface InternalNote {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  teamId: string;
  createdAt: Date;
}

export interface Escalation {
  id: string;
  ticketId?: string;
  ruleId?: string;
  triggeredAt: Date;
  action: EscalationAction;
  message: string;
}

export interface SlaPolicy {
  id: string;
  name: string;
  description: string | null;
  priority: TicketPriority;
  responseTimeHours: number;
  resolveTimeHours: number;
  isActive: boolean;
}

export interface EscalationRule {
  id: string;
  slaPolicyId: string;
  triggerPercent: number;
  action: EscalationAction;
  message: string;
  createdAt: Date;
}

export interface NotificationTask {
  id: string;
  escalationId: string;
  recipientType: string;
  recipientId: string | null;
  status: NotificationStatus;
  message: string;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const CreateEscalationRuleSchema = z.object({
  slaPolicyId: z.string().min(1, "SLA 策略不能为空"),
  triggerPercent: z.number().min(1).max(99, "触发百分比必须在1-99之间"),
  action: EscalationAction,
  message: z.string().min(5, "消息内容至少需要5个字符"),
});

export type CreateEscalationRuleInput = z.infer<typeof CreateEscalationRuleSchema>;

export const UpdateEscalationRuleSchema = z.object({
  triggerPercent: z.number().min(1).max(99).optional(),
  action: EscalationAction.optional(),
  message: z.string().min(5).optional(),
});

export type UpdateEscalationRuleInput = z.infer<typeof UpdateEscalationRuleSchema>;

export type ErrorType = "NOT_FOUND" | "UNAUTHORIZED" | "FORBIDDEN" | "VALIDATION_ERROR" | "INTERNAL_ERROR";

export class AppError extends Error {
  type: ErrorType;
  constructor(type: ErrorType, message: string) {
    super(message);
    this.name = "AppError";
    this.type = type;
  }
}

export interface CurrentUser {
  id: string;
  role: UserRole;
  teamId: string;
}

export interface SlaCalculationInput {
  deadline: Date;
  status: TicketStatus;
  slaPolicy?: SlaPolicy;
  createdAt?: Date;
}

export function calculateSlaStatus(input: SlaCalculationInput): {
  status: SlaStatus;
  timeRemaining: number;
  percentComplete: number;
} {
  const { deadline, status, slaPolicy, createdAt } = input;

  if (status === "RESOLVED" || status === "CLOSED") {
    return {
      status: "RESOLVED",
      timeRemaining: 0,
      percentComplete: 100,
    };
  }

  const now = new Date();
  const timeRemaining = deadline.getTime() - now.getTime();

  let totalDuration: number;
  if (slaPolicy && createdAt) {
    totalDuration = slaPolicy.resolveTimeHours * 60 * 60 * 1000;
  } else {
    totalDuration = 24 * 60 * 60 * 1000;
  }

  const percentComplete = Math.min(100, Math.max(0, ((totalDuration - timeRemaining) / totalDuration) * 100));

  if (status === "PAUSED") {
    return {
      status: "ON_TRACK",
      timeRemaining,
      percentComplete,
    };
  }

  let slaStatus: SlaStatus;
  if (timeRemaining < 0) {
    slaStatus = "BREACHED";
  } else if (timeRemaining < totalDuration * 0.25) {
    slaStatus = "WARNING";
  } else {
    slaStatus = "ON_TRACK";
  }

  return {
    status: slaStatus,
    timeRemaining,
    percentComplete,
  };
}

export function formatTimeRemaining(milliseconds: number): string {
  if (milliseconds < 0) {
    const absolute = Math.abs(milliseconds);
    const hours = Math.floor(absolute / (1000 * 60 * 60));
    const minutes = Math.floor((absolute % (1000 * 60 * 60)) / (1000 * 60));
    return `逾期 ${hours}小时${minutes}分钟`;
  }

  const hours = Math.floor(milliseconds / (1000 * 60 * 60));
  const minutes = Math.floor((milliseconds % (1000 * 60 * 60)) / (1000 * 60));
  return `${hours}小时${minutes}分钟`;
}

export function getSlaStatusLabel(slaStatus: SlaStatus): string {
  switch (slaStatus) {
    case "BREACHED":
      return "已超时";
    case "WARNING":
      return "即将超时";
    case "ON_TRACK":
      return "正常";
    case "RESOLVED":
      return "已解决";
  }
}

export const PermissionCheck = {
  canViewTicket(user: CurrentUser, ticketCustomerId: string): boolean {
    if (user.role === "ADMIN" || user.role === "PARTNER") {
      return true;
    }
    return ticketCustomerId === user.id;
  },

  canEditTicket(user: CurrentUser, ticketCustomerId: string): boolean {
    if (user.role === "ADMIN" || user.role === "PARTNER") {
      return true;
    }
    return ticketCustomerId === user.id;
  },

  canViewInternalNotes(user: CurrentUser, noteTeamId: string): boolean {
    if (user.role !== "ADMIN" && user.role !== "PARTNER") {
      return false;
    }
    return user.teamId === noteTeamId;
  },

  canViewAllNotesForTicket(user: CurrentUser, ticketTeamId: string): boolean {
    if (user.role !== "ADMIN" && user.role !== "PARTNER") {
      return false;
    }
    return user.teamId === ticketTeamId;
  },

  canAddInternalNote(user: CurrentUser): boolean {
    return user.role === "ADMIN" || user.role === "PARTNER";
  },

  canManageEscalations(user: CurrentUser): boolean {
    return user.role === "ADMIN" || user.role === "PARTNER";
  },
};

export function getPriorityColor(priority: TicketPriority): string {
  switch (priority) {
    case "URGENT":
      return "bg-red-500";
    case "HIGH":
      return "bg-orange-500";
    case "MEDIUM":
      return "bg-yellow-500";
    case "LOW":
      return "bg-green-500";
  }
}

export function getSlaStatusColor(slaStatus: SlaStatus): string {
  switch (slaStatus) {
    case "BREACHED":
      return "text-red-600 bg-red-50";
    case "WARNING":
      return "text-yellow-600 bg-yellow-50";
    case "ON_TRACK":
      return "text-green-600 bg-green-50";
    case "RESOLVED":
      return "text-gray-600 bg-gray-50";
  }
}

export function canViewTicket(userRole: UserRole, ticketCustomerId: string, currentUserId: string): boolean {
  const user: CurrentUser = { id: currentUserId, role: userRole, teamId: "" };
  return PermissionCheck.canViewTicket(user, ticketCustomerId);
}

export function canEditTicket(userRole: UserRole, ticketCustomerId: string, currentUserId: string): boolean {
  const user: CurrentUser = { id: currentUserId, role: userRole, teamId: "" };
  return PermissionCheck.canEditTicket(user, ticketCustomerId);
}

export function canViewInternalNotes(userRole: UserRole, userTeamId: string, noteTeamId: string): boolean {
  const user: CurrentUser = { id: "", role: userRole, teamId: userTeamId };
  return PermissionCheck.canViewInternalNotes(user, noteTeamId);
}

export function canViewAllNotesForTicket(userRole: UserRole, userTeamId: string, ticketTeamId: string): boolean {
  const user: CurrentUser = { id: "", role: userRole, teamId: userTeamId };
  return PermissionCheck.canViewAllNotesForTicket(user, ticketTeamId);
}

export function canAddInternalNote(userRole: UserRole): boolean {
  const user: CurrentUser = { id: "", role: userRole, teamId: "" };
  return PermissionCheck.canAddInternalNote(user);
}
