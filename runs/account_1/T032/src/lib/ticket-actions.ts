"use server";

import {
  CreateTicketSchema,
  UpdateTicketSchema,
  CreateReplySchema,
  CreateNoteSchema,
  type CreateTicketInput,
  type UpdateTicketInput,
  type CreateReplyInput,
  type CreateNoteInput,
  type TicketWithSla,
  type TicketDetail,
  type SlaPolicy,
  calculateSlaStatus,
  canViewAllNotesForTicket,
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

export async function getSlaPolicies(): Promise<SlaPolicy[]> {
  const policies: SlaPolicy[] = [
    {
      id: "policy-1",
      name: "紧急工单 SLA",
      description: "紧急工单需在4小时内响应，24小时内解决",
      priority: "URGENT",
      responseTimeHours: 4,
      resolveTimeHours: 24,
      isActive: true,
    },
    {
      id: "policy-2",
      name: "高优先级 SLA",
      description: "高优先级工单需在8小时内响应，48小时内解决",
      priority: "HIGH",
      responseTimeHours: 8,
      resolveTimeHours: 48,
      isActive: true,
    },
    {
      id: "policy-3",
      name: "中优先级 SLA",
      description: "中优先级工单需在24小时内响应，72小时内解决",
      priority: "MEDIUM",
      responseTimeHours: 24,
      resolveTimeHours: 72,
      isActive: true,
    },
    {
      id: "policy-4",
      name: "低优先级 SLA",
      description: "低优先级工单需在48小时内响应，120小时内解决",
      priority: "LOW",
      responseTimeHours: 48,
      resolveTimeHours: 120,
      isActive: true,
    },
  ];
  return policies;
}

async function getSlaPolicyForPriority(priority: string): Promise<SlaPolicy> {
  const policies = await getSlaPolicies();
  const policy = policies.find((p) => p.priority === priority);
  return policy || policies[0];
}

function calculateSlaDeadline(resolveTimeHours: number): Date {
  const deadline = new Date();
  deadline.setHours(deadline.getHours() + resolveTimeHours);
  return deadline;
}

export async function getTickets(): Promise<TicketWithSla[]> {
  const user = getCurrentUser();
  
  const mockTickets: any[] = [
    {
      id: "ticket-1",
      title: "系统无法登录",
      description: "用户反映无法正常登录系统，出现权限错误",
      status: "OPEN",
      priority: "HIGH",
      customerId: "customer-1",
      assigneeId: "partner-1",
      teamId: "team-1",
      slaPolicyId: "policy-2",
      slaDeadline: new Date(Date.now() + 36 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
      updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      customerName: "张三",
      assigneeName: "李四",
      replyCount: 2,
      noteCount: 1,
    },
    {
      id: "ticket-2",
      title: "账单金额有误",
      description: "本月账单显示金额与实际消费不符，需要核对",
      status: "PAUSED",
      priority: "MEDIUM",
      customerId: "customer-2",
      assigneeId: null,
      teamId: "team-1",
      slaPolicyId: "policy-3",
      slaDeadline: new Date(Date.now() + 60 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
      updatedAt: new Date(Date.now() - 1 * 60 * 60 * 1000),
      customerName: "王五",
      assigneeName: null,
      replyCount: 3,
      noteCount: 2,
    },
    {
      id: "ticket-3",
      title: "API 响应超时",
      description: "部分 API 接口响应时间过长，影响业务流程",
      status: "OPEN",
      priority: "URGENT",
      customerId: "customer-1",
      assigneeId: "partner-2",
      teamId: "team-2",
      slaPolicyId: "policy-1",
      slaDeadline: new Date(Date.now() - 2 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000),
      updatedAt: new Date(Date.now() - 30 * 60 * 1000),
      customerName: "张三",
      assigneeName: "赵六",
      replyCount: 5,
      noteCount: 3,
    },
  ];

  return mockTickets.map((ticket) => {
    const sla = calculateSlaStatus({
      deadline: ticket.slaDeadline,
      status: ticket.status,
    });
    return {
      ...ticket,
      slaStatus: sla.status,
      slaTimeRemaining: sla.timeRemaining,
      slaPercentComplete: sla.percentComplete,
    };
  });
}

export async function getTicketById(ticketId: string): Promise<TicketDetail | null> {
  const user = getCurrentUser();
  
  const tickets = await getTickets();
  const ticket = tickets.find((t) => t.id === ticketId);
  
  if (!ticket) return null;
  
  if (!PermissionCheck.canViewTicket(user, ticket.customerId)) {
    throw new AppError("FORBIDDEN", "无权访问此工单");
  }

  const canViewNotes = canViewAllNotesForTicket(user.role, user.teamId, ticket.teamId);

  const detail: TicketDetail = {
    ...ticket,
    replies: [
      {
        id: "reply-1",
        authorId: "partner-1",
        authorName: "李四",
        content: "您好，我们已收到您的问题，正在调查中。",
        isVisibleToCustomer: true,
        createdAt: new Date(Date.now() - 10 * 60 * 60 * 1000),
      },
      {
        id: "reply-2",
        authorId: "customer-1",
        authorName: "张三",
        content: "好的，麻烦尽快处理，谢谢！",
        isVisibleToCustomer: true,
        createdAt: new Date(Date.now() - 8 * 60 * 60 * 1000),
      },
    ],
    notes: canViewNotes
      ? [
          {
            id: "note-1",
            authorId: "partner-2",
            authorName: "赵六",
            content: "需要检查权限服务的日志，可能是最近的更新导致的问题。",
            teamId: ticket.teamId,
            createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
          },
        ]
      : [],
    escalations: [
      {
        id: "escalation-1",
        triggeredAt: new Date(Date.now() - 1 * 60 * 60 * 1000),
        action: "NOTIFY_TEAM",
        message: "工单已超过 75% SLA 时间，已通知团队",
      },
    ],
  };

  return detail;
}

export async function createTicket(input: CreateTicketInput) {
  const user = getCurrentUser();
  const validated = CreateTicketSchema.parse(input);
  
  const slaPolicy = await getSlaPolicyForPriority(validated.priority);
  const slaDeadline = calculateSlaDeadline(slaPolicy.resolveTimeHours);
  
  const newTicket = {
    id: `ticket-${Date.now()}`,
    title: validated.title,
    description: validated.description,
    status: "OPEN",
    priority: validated.priority,
    customerId: validated.customerId,
    assigneeId: null,
    teamId: user.teamId,
    slaPolicyId: slaPolicy.id,
    slaDeadline,
    createdAt: new Date(),
    updatedAt: new Date(),
    slaStatus: "ON_TRACK",
    slaTimeRemaining: slaPolicy.resolveTimeHours * 60 * 60 * 1000,
    slaPercentComplete: 0,
    customerName: "当前客户",
    assigneeName: null,
    replyCount: 0,
    noteCount: 0,
  };

  return { success: true, ticket: newTicket, message: "工单创建成功" };
}

export async function updateTicket(ticketId: string, input: UpdateTicketInput) {
  const user = getCurrentUser();
  const validated = UpdateTicketSchema.parse(input);
  
  const ticket = await getTicketById(ticketId);
  if (!ticket) {
    throw new AppError("NOT_FOUND", "工单不存在");
  }
  
  if (!PermissionCheck.canEditTicket(user, ticket.customerId)) {
    throw new AppError("FORBIDDEN", "无权编辑此工单");
  }

  return { success: true, message: "工单更新成功" };
}

export async function addReply(input: CreateReplyInput) {
  const user = getCurrentUser();
  const validated = CreateReplySchema.parse(input);
  
  const ticket = await getTicketById(validated.ticketId);
  if (!ticket) {
    throw new AppError("NOT_FOUND", "工单不存在");
  }
  
  if (!PermissionCheck.canViewTicket(user, ticket.customerId)) {
    throw new AppError("FORBIDDEN", "无权访问此工单");
  }

  const newReply = {
    id: `reply-${Date.now()}`,
    authorId: user.id,
    authorName: "当前用户",
    content: validated.content,
    isVisibleToCustomer: validated.isVisibleToCustomer,
    createdAt: new Date(),
  };

  return { success: true, reply: newReply, message: "回复添加成功" };
}

export async function addInternalNote(input: CreateNoteInput) {
  const user = getCurrentUser();
  const validated = CreateNoteSchema.parse(input);
  
  if (!PermissionCheck.canAddInternalNote(user)) {
    throw new AppError("FORBIDDEN", "无权添加内部备注");
  }
  
  const ticket = await getTicketById(validated.ticketId);
  if (!ticket) {
    throw new AppError("NOT_FOUND", "工单不存在");
  }

  const newNote = {
    id: `note-${Date.now()}`,
    authorId: user.id,
    authorName: "当前用户",
    content: validated.content,
    teamId: ticket.teamId,
    createdAt: new Date(),
  };

  return { success: true, note: newNote, message: "内部备注添加成功" };
}
