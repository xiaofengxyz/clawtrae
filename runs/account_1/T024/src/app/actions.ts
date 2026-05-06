'use server';

import { revalidatePath } from 'next/cache';
import prisma from '../lib/prisma';
import { 
  canTransition, 
  getNextStatus, 
  canTransitionProfileChange, 
  getNextProfileChangeStatus 
} from '../lib/state-machine';
import { 
  canEditOnboarding, 
  canSubmitOnboarding, 
  canReviewOnboarding,
  canApproveOnboarding,
  canRejectOnboarding,
  canViewOnboarding,
  canEditProfileChange,
  canSubmitProfileChange,
  canReviewProfileChange,
  canApproveProfileChange,
  canRejectProfileChange,
  canViewProfileChange
} from '../lib/permissions';
import { 
  OnboardingStatus, 
  AuditAction, 
  TeamRole, 
  ProfileChangeStatus, 
  ProfileChangeAction 
} from '@prisma/client';
import { z } from 'zod';

const BasicInfoSchema = z.object({
  onboardingId: z.string(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  contactEmail: z.string().email().optional(),
  companyAddress: z.string().optional(),
});

const BusinessInfoSchema = z.object({
  onboardingId: z.string(),
  businessLicense: z.string().optional(),
  unifiedSocialCode: z.string().optional(),
  legalPerson: z.string().optional(),
  businessScope: z.string().optional(),
});

const QualificationInfoSchema = z.object({
  onboardingId: z.string(),
  roadTransportLicense: z.string().optional(),
  vehicleCount: z.coerce.number().int().positive().optional(),
  driverCount: z.coerce.number().int().positive().optional(),
  serviceArea: z.string().optional(),
});

const BankInfoSchema = z.object({
  onboardingId: z.string(),
  bankName: z.string().optional(),
  bankAccount: z.string().optional(),
  accountName: z.string().optional(),
});

async function getUserTeamInfo(userId: string, teamId?: string) {
  if (teamId) {
    const member = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId } },
      select: { role: true, teamId: true },
    });
    return member;
  }
  
  const member = await prisma.teamMember.findFirst({
    where: { userId },
    select: { role: true, teamId: true },
    orderBy: { createdAt: 'asc' },
  });
  return member;
}

export async function createOnboarding(userId: string, teamId?: string, carrierName?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);
  
  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限创建入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.create({
    data: {
      carrierName,
      status: OnboardingStatus.DRAFT,
      createdBy: userId,
      teamId: teamInfo.teamId,
    },
  });

  return { success: true, data: onboarding };
}

export async function saveBasicInfo(formData: FormData) {
  const data = {
    onboardingId: formData.get('onboardingId') as string,
    contactName: formData.get('contactName') as string,
    contactPhone: formData.get('contactPhone') as string,
    contactEmail: formData.get('contactEmail') as string,
    companyAddress: formData.get('companyAddress') as string,
  };

  const parsed = BasicInfoSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: '数据格式错误' };
  }

  const userId = formData.get('userId') as string;
  const teamId = formData.get('teamId') as string | undefined;
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限编辑基本信息' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: parsed.data.onboardingId },
    select: { status: true, teamId: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
  }

  if (onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该入驻申请' };
  }

  if (onboarding.status !== OnboardingStatus.DRAFT && 
      onboarding.status !== OnboardingStatus.REJECTED) {
    return { success: false, error: '当前状态不可编辑' };
  }

  const { onboardingId, ...infoData } = parsed.data;

  await prisma.basicInfo.upsert({
    where: { onboardingId },
    update: infoData,
    create: {
      onboardingId,
      ...infoData,
    },
  });

  revalidatePath('/onboarding');
  return { success: true };
}

export async function saveBusinessInfo(formData: FormData) {
  const data = {
    onboardingId: formData.get('onboardingId') as string,
    businessLicense: formData.get('businessLicense') as string,
    unifiedSocialCode: formData.get('unifiedSocialCode') as string,
    legalPerson: formData.get('legalPerson') as string,
    businessScope: formData.get('businessScope') as string,
  };

  const parsed = BusinessInfoSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: '数据格式错误' };
  }

  const userId = formData.get('userId') as string;
  const teamId = formData.get('teamId') as string | undefined;
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限编辑工商信息' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: parsed.data.onboardingId },
    select: { status: true, teamId: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
  }

  if (onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该入驻申请' };
  }

  if (onboarding.status !== OnboardingStatus.DRAFT && 
      onboarding.status !== OnboardingStatus.REJECTED) {
    return { success: false, error: '当前状态不可编辑' };
  }

  const { onboardingId, ...infoData } = parsed.data;

  await prisma.businessInfo.upsert({
    where: { onboardingId },
    update: infoData,
    create: {
      onboardingId,
      ...infoData,
    },
  });

  revalidatePath('/onboarding');
  return { success: true };
}

export async function saveQualificationInfo(formData: FormData) {
  const data = {
    onboardingId: formData.get('onboardingId') as string,
    roadTransportLicense: formData.get('roadTransportLicense') as string,
    vehicleCount: formData.get('vehicleCount') as string,
    driverCount: formData.get('driverCount') as string,
    serviceArea: formData.get('serviceArea') as string,
  };

  const parsed = QualificationInfoSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: '数据格式错误' };
  }

  const userId = formData.get('userId') as string;
  const teamId = formData.get('teamId') as string | undefined;
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限编辑资质信息' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: parsed.data.onboardingId },
    select: { status: true, teamId: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
  }

  if (onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该入驻申请' };
  }

  if (onboarding.status !== OnboardingStatus.DRAFT && 
      onboarding.status !== OnboardingStatus.REJECTED) {
    return { success: false, error: '当前状态不可编辑' };
  }

  const { onboardingId, ...infoData } = parsed.data;

  await prisma.qualificationInfo.upsert({
    where: { onboardingId },
    update: infoData,
    create: {
      onboardingId,
      ...infoData,
    },
  });

  revalidatePath('/onboarding');
  return { success: true };
}

export async function saveBankInfo(formData: FormData) {
  const data = {
    onboardingId: formData.get('onboardingId') as string,
    bankName: formData.get('bankName') as string,
    bankAccount: formData.get('bankAccount') as string,
    accountName: formData.get('accountName') as string,
  };

  const parsed = BankInfoSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: '数据格式错误' };
  }

  const userId = formData.get('userId') as string;
  const teamId = formData.get('teamId') as string | undefined;
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限编辑银行信息' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: parsed.data.onboardingId },
    select: { status: true, teamId: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
  }

  if (onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该入驻申请' };
  }

  if (onboarding.status !== OnboardingStatus.DRAFT && 
      onboarding.status !== OnboardingStatus.REJECTED) {
    return { success: false, error: '当前状态不可编辑' };
  }

  const { onboardingId, ...infoData } = parsed.data;

  await prisma.bankInfo.upsert({
    where: { onboardingId },
    update: infoData,
    create: {
      onboardingId,
      ...infoData,
    },
  });

  revalidatePath('/onboarding');
  return { success: true };
}

export async function submitOnboarding(onboardingId: string, userId: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canSubmitOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限提交入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    select: { status: true, teamId: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
  }

  if (onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该入驻申请' };
  }

  if (!canTransition(onboarding.status, AuditAction.SUBMIT)) {
    return { success: false, error: '当前状态无法提交' };
  }

  const nextStatus = getNextStatus(onboarding.status, AuditAction.SUBMIT);
  if (!nextStatus) {
    return { success: false, error: '状态转换失败' };
  }

  await prisma.$transaction([
    prisma.carrierOnboarding.update({
      where: { id: onboardingId },
      data: {
        status: nextStatus,
        submittedAt: new Date(),
      },
    }),
    prisma.auditRecord.create({
      data: {
        onboardingId,
        userId,
        action: AuditAction.SUBMIT,
        fromStatus: onboarding.status,
        toStatus: nextStatus,
        comment: '提交入驻申请',
      },
    }),
  ]);

  revalidatePath('/onboarding');
  revalidatePath('/dashboard');
  return { success: true };
}

export async function reviewOnboarding(onboardingId: string, userId: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canReviewOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限审核入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    select: { status: true, teamId: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
  }

  if (onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该入驻申请' };
  }

  if (!canTransition(onboarding.status, AuditAction.REVIEW)) {
    return { success: false, error: '当前状态无法开始审核' };
  }

  const nextStatus = getNextStatus(onboarding.status, AuditAction.REVIEW);
  if (!nextStatus) {
    return { success: false, error: '状态转换失败' };
  }

  await prisma.$transaction([
    prisma.carrierOnboarding.update({
      where: { id: onboardingId },
      data: {
        status: nextStatus,
        reviewedAt: new Date(),
      },
    }),
    prisma.auditRecord.create({
      data: {
        onboardingId,
        userId,
        action: AuditAction.REVIEW,
        fromStatus: onboarding.status,
        toStatus: nextStatus,
        comment: '开始审核',
      },
    }),
  ]);

  revalidatePath('/onboarding');
  revalidatePath('/dashboard');
  return { success: true };
}

export async function approveOnboarding(onboardingId: string, userId: string, comment?: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canApproveOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限通过入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    select: { status: true, teamId: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
  }

  if (onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该入驻申请' };
  }

  if (!canTransition(onboarding.status, AuditAction.APPROVE)) {
    return { success: false, error: '当前状态无法通过' };
  }

  const nextStatus = getNextStatus(onboarding.status, AuditAction.APPROVE);
  if (!nextStatus) {
    return { success: false, error: '状态转换失败' };
  }

  await prisma.$transaction([
    prisma.carrierOnboarding.update({
      where: { id: onboardingId },
      data: {
        status: nextStatus,
        approvedAt: new Date(),
      },
    }),
    prisma.auditRecord.create({
      data: {
        onboardingId,
        userId,
        action: AuditAction.APPROVE,
        fromStatus: onboarding.status,
        toStatus: nextStatus,
        comment: comment || '审核通过',
      },
    }),
  ]);

  revalidatePath('/onboarding');
  revalidatePath('/dashboard');
  return { success: true };
}

const RejectionReasonSchema = z.object({
  category: z.string().min(1, '问题分类不能为空'),
  reason: z.string().min(1, '问题描述不能为空'),
  suggestion: z.string().optional(),
});

export async function rejectOnboarding(
  onboardingId: string, 
  userId: string, 
  rejectionReasons: { category: string; reason: string; suggestion?: string }[],
  teamId?: string
) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canRejectOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限驳回入驻申请' };
  }

  if (!rejectionReasons || rejectionReasons.length === 0) {
    return { success: false, error: '请至少提供一项驳回原因' };
  }

  for (const reason of rejectionReasons) {
    const parsed = RejectionReasonSchema.safeParse(reason);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || '驳回原因格式错误' };
    }
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    select: { status: true, teamId: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
  }

  if (onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该入驻申请' };
  }

  if (!canTransition(onboarding.status, AuditAction.REJECT)) {
    return { success: false, error: '当前状态无法驳回' };
  }

  const nextStatus = getNextStatus(onboarding.status, AuditAction.REJECT);
  if (!nextStatus) {
    return { success: false, error: '状态转换失败' };
  }

  await prisma.$transaction([
    prisma.carrierOnboarding.update({
      where: { id: onboardingId },
      data: {
        status: nextStatus,
        rejectedAt: new Date(),
      },
    }),
    prisma.auditRecord.create({
      data: {
        onboardingId,
        userId,
        action: AuditAction.REJECT,
        fromStatus: onboarding.status,
        toStatus: nextStatus,
        comment: `驳回原因: ${rejectionReasons.length} 项`,
      },
    }),
    ...rejectionReasons.map((r) =>
      prisma.rejectionReason.create({
        data: {
          onboardingId,
          category: r.category.trim(),
          reason: r.reason.trim(),
          suggestion: r.suggestion?.trim() || null,
        },
      })
    ),
  ]);

  revalidatePath('/onboarding');
  revalidatePath('/dashboard');
  return { success: true };
}

export async function resubmitOnboarding(onboardingId: string, userId: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canSubmitOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限重新提交入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    select: { status: true, teamId: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
  }

  if (onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该入驻申请' };
  }

  if (!canTransition(onboarding.status, AuditAction.RESUBMIT)) {
    return { success: false, error: '当前状态无法重新提交' };
  }

  const unresolvedReasons = await prisma.rejectionReason.count({
    where: { onboardingId, isResolved: false },
  });

  if (unresolvedReasons > 0) {
    return { success: false, error: '还有未解决的驳回原因' };
  }

  const nextStatus = getNextStatus(onboarding.status, AuditAction.RESUBMIT);
  if (!nextStatus) {
    return { success: false, error: '状态转换失败' };
  }

  await prisma.$transaction([
    prisma.carrierOnboarding.update({
      where: { id: onboardingId },
      data: {
        status: nextStatus,
        submittedAt: new Date(),
      },
    }),
    prisma.auditRecord.create({
      data: {
        onboardingId,
        userId,
        action: AuditAction.RESUBMIT,
        fromStatus: onboarding.status,
        toStatus: nextStatus,
        comment: '重新提交入驻申请',
      },
    }),
  ]);

  revalidatePath('/onboarding');
  revalidatePath('/dashboard');
  return { success: true };
}

export async function resolveRejectionReason(reasonId: string, userId: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限处理驳回原因' };
  }

  const rejectionReason = await prisma.rejectionReason.findUnique({
    where: { id: reasonId },
    include: {
      onboarding: {
        select: { teamId: true },
      },
    },
  });

  if (!rejectionReason) {
    return { success: false, error: '驳回原因不存在' };
  }

  if (rejectionReason.onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权处理该驳回原因' };
  }

  await prisma.rejectionReason.update({
    where: { id: reasonId },
    data: { isResolved: true },
  });

  revalidatePath('/onboarding');
  return { success: true };
}

export async function getOnboardingDetail(onboardingId: string, userId: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canViewOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限查看入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    include: {
      basicInfo: true,
      businessInfo: true,
      qualificationInfo: true,
      bankInfo: true,
      auditRecords: {
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { name: true } } },
      },
      rejectionReasons: {
        orderBy: { createdAt: 'desc' },
      },
      user: { select: { name: true } },
    },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
  }

  if (onboarding.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该入驻申请' };
  }

  return { success: true, data: onboarding };
}

export async function getOnboardingList(userId: string, teamId?: string, status?: OnboardingStatus) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canViewOnboarding(teamInfo.role)) {
    return { success: false, error: '无权限查看入驻申请列表' };
  }

  const where: any = {
    teamId: teamInfo.teamId,
  };
  if (status) {
    where.status = status;
  }

  const onboardings = await prisma.carrierOnboarding.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { name: true } },
    },
  });

  return { success: true, data: onboardings };
}

const BasicInfoChangesSchema = z.object({
  requestId: z.string(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  contactEmail: z.string().email().optional(),
  companyAddress: z.string().optional(),
});

const BusinessInfoChangesSchema = z.object({
  requestId: z.string(),
  businessLicense: z.string().optional(),
  unifiedSocialCode: z.string().optional(),
  legalPerson: z.string().optional(),
  businessScope: z.string().optional(),
});

const QualificationChangesSchema = z.object({
  requestId: z.string(),
  roadTransportLicense: z.string().optional(),
  vehicleCount: z.coerce.number().int().positive().optional(),
  driverCount: z.coerce.number().int().positive().optional(),
  serviceArea: z.string().optional(),
});

const BankInfoChangesSchema = z.object({
  requestId: z.string(),
  bankName: z.string().optional(),
  bankAccount: z.string().optional(),
  accountName: z.string().optional(),
});

export async function createProfileChangeRequest(userId: string, teamId?: string, requestTitle?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限创建资料变更申请' };
  }

  const request = await prisma.profileChangeRequest.create({
    data: {
      requestTitle: requestTitle || '资料变更申请',
      status: ProfileChangeStatus.DRAFT,
      createdBy: userId,
      teamId: teamInfo.teamId,
    },
  });

  return { success: true, data: request };
}

export async function saveBasicInfoChanges(formData: FormData) {
  const data = {
    requestId: formData.get('requestId') as string,
    contactName: formData.get('contactName') as string,
    contactPhone: formData.get('contactPhone') as string,
    contactEmail: formData.get('contactEmail') as string,
    companyAddress: formData.get('companyAddress') as string,
  };

  const parsed = BasicInfoChangesSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: '数据格式错误' };
  }

  const userId = formData.get('userId') as string;
  const teamId = formData.get('teamId') as string | undefined;
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限编辑基本信息变更' };
  }

  const request = await prisma.profileChangeRequest.findUnique({
    where: { id: parsed.data.requestId },
    select: { status: true, teamId: true },
  });

  if (!request) {
    return { success: false, error: '资料变更申请不存在' };
  }

  if (request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该资料变更申请' };
  }

  if (request.status !== ProfileChangeStatus.DRAFT && 
      request.status !== ProfileChangeStatus.REJECTED) {
    return { success: false, error: '当前状态不可编辑' };
  }

  const { requestId, ...infoData } = parsed.data;

  await prisma.basicInfoChanges.upsert({
    where: { requestId },
    update: infoData,
    create: {
      requestId,
      ...infoData,
    },
  });

  revalidatePath('/profile-change');
  return { success: true };
}

export async function saveBusinessInfoChanges(formData: FormData) {
  const data = {
    requestId: formData.get('requestId') as string,
    businessLicense: formData.get('businessLicense') as string,
    unifiedSocialCode: formData.get('unifiedSocialCode') as string,
    legalPerson: formData.get('legalPerson') as string,
    businessScope: formData.get('businessScope') as string,
  };

  const parsed = BusinessInfoChangesSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: '数据格式错误' };
  }

  const userId = formData.get('userId') as string;
  const teamId = formData.get('teamId') as string | undefined;
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限编辑工商信息变更' };
  }

  const request = await prisma.profileChangeRequest.findUnique({
    where: { id: parsed.data.requestId },
    select: { status: true, teamId: true },
  });

  if (!request) {
    return { success: false, error: '资料变更申请不存在' };
  }

  if (request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该资料变更申请' };
  }

  if (request.status !== ProfileChangeStatus.DRAFT && 
      request.status !== ProfileChangeStatus.REJECTED) {
    return { success: false, error: '当前状态不可编辑' };
  }

  const { requestId, ...infoData } = parsed.data;

  await prisma.businessInfoChanges.upsert({
    where: { requestId },
    update: infoData,
    create: {
      requestId,
      ...infoData,
    },
  });

  revalidatePath('/profile-change');
  return { success: true };
}

export async function saveQualificationChanges(formData: FormData) {
  const data = {
    requestId: formData.get('requestId') as string,
    roadTransportLicense: formData.get('roadTransportLicense') as string,
    vehicleCount: formData.get('vehicleCount') as string,
    driverCount: formData.get('driverCount') as string,
    serviceArea: formData.get('serviceArea') as string,
  };

  const parsed = QualificationChangesSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: '数据格式错误' };
  }

  const userId = formData.get('userId') as string;
  const teamId = formData.get('teamId') as string | undefined;
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限编辑资质信息变更' };
  }

  const request = await prisma.profileChangeRequest.findUnique({
    where: { id: parsed.data.requestId },
    select: { status: true, teamId: true },
  });

  if (!request) {
    return { success: false, error: '资料变更申请不存在' };
  }

  if (request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该资料变更申请' };
  }

  if (request.status !== ProfileChangeStatus.DRAFT && 
      request.status !== ProfileChangeStatus.REJECTED) {
    return { success: false, error: '当前状态不可编辑' };
  }

  const { requestId, ...infoData } = parsed.data;

  await prisma.qualificationChanges.upsert({
    where: { requestId },
    update: infoData,
    create: {
      requestId,
      ...infoData,
    },
  });

  revalidatePath('/profile-change');
  return { success: true };
}

export async function saveBankInfoChanges(formData: FormData) {
  const data = {
    requestId: formData.get('requestId') as string,
    bankName: formData.get('bankName') as string,
    bankAccount: formData.get('bankAccount') as string,
    accountName: formData.get('accountName') as string,
  };

  const parsed = BankInfoChangesSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: '数据格式错误' };
  }

  const userId = formData.get('userId') as string;
  const teamId = formData.get('teamId') as string | undefined;
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限编辑银行信息变更' };
  }

  const request = await prisma.profileChangeRequest.findUnique({
    where: { id: parsed.data.requestId },
    select: { status: true, teamId: true },
  });

  if (!request) {
    return { success: false, error: '资料变更申请不存在' };
  }

  if (request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该资料变更申请' };
  }

  if (request.status !== ProfileChangeStatus.DRAFT && 
      request.status !== ProfileChangeStatus.REJECTED) {
    return { success: false, error: '当前状态不可编辑' };
  }

  const { requestId, ...infoData } = parsed.data;

  await prisma.bankInfoChanges.upsert({
    where: { requestId },
    update: infoData,
    create: {
      requestId,
      ...infoData,
    },
  });

  revalidatePath('/profile-change');
  return { success: true };
}

export async function submitProfileChange(requestId: string, userId: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canSubmitProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限提交资料变更申请' };
  }

  const request = await prisma.profileChangeRequest.findUnique({
    where: { id: requestId },
    select: { status: true, teamId: true },
  });

  if (!request) {
    return { success: false, error: '资料变更申请不存在' };
  }

  if (request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该资料变更申请' };
  }

  if (!canTransitionProfileChange(request.status, ProfileChangeAction.SUBMIT)) {
    return { success: false, error: '当前状态无法提交' };
  }

  const nextStatus = getNextProfileChangeStatus(request.status, ProfileChangeAction.SUBMIT);
  if (!nextStatus) {
    return { success: false, error: '状态转换失败' };
  }

  await prisma.$transaction([
    prisma.profileChangeRequest.update({
      where: { id: requestId },
      data: {
        status: nextStatus,
        submittedAt: new Date(),
      },
    }),
    prisma.profileChangeAuditRecord.create({
      data: {
        requestId,
        userId,
        action: ProfileChangeAction.SUBMIT,
        fromStatus: request.status,
        toStatus: nextStatus,
        comment: '提交资料变更申请',
      },
    }),
  ]);

  revalidatePath('/profile-change');
  revalidatePath('/dashboard');
  return { success: true };
}

export async function reviewProfileChange(requestId: string, userId: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canReviewProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限审核资料变更申请' };
  }

  const request = await prisma.profileChangeRequest.findUnique({
    where: { id: requestId },
    select: { status: true, teamId: true },
  });

  if (!request) {
    return { success: false, error: '资料变更申请不存在' };
  }

  if (request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该资料变更申请' };
  }

  if (!canTransitionProfileChange(request.status, ProfileChangeAction.REVIEW)) {
    return { success: false, error: '当前状态无法开始审核' };
  }

  const nextStatus = getNextProfileChangeStatus(request.status, ProfileChangeAction.REVIEW);
  if (!nextStatus) {
    return { success: false, error: '状态转换失败' };
  }

  await prisma.$transaction([
    prisma.profileChangeRequest.update({
      where: { id: requestId },
      data: {
        status: nextStatus,
        reviewedAt: new Date(),
      },
    }),
    prisma.profileChangeAuditRecord.create({
      data: {
        requestId,
        userId,
        action: ProfileChangeAction.REVIEW,
        fromStatus: request.status,
        toStatus: nextStatus,
        comment: '开始审核',
      },
    }),
  ]);

  revalidatePath('/profile-change');
  revalidatePath('/dashboard');
  return { success: true };
}

export async function approveProfileChange(requestId: string, userId: string, comment?: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canApproveProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限通过资料变更申请' };
  }

  const request = await prisma.profileChangeRequest.findUnique({
    where: { id: requestId },
    select: { status: true, teamId: true },
  });

  if (!request) {
    return { success: false, error: '资料变更申请不存在' };
  }

  if (request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该资料变更申请' };
  }

  if (!canTransitionProfileChange(request.status, ProfileChangeAction.APPROVE)) {
    return { success: false, error: '当前状态无法通过' };
  }

  const nextStatus = getNextProfileChangeStatus(request.status, ProfileChangeAction.APPROVE);
  if (!nextStatus) {
    return { success: false, error: '状态转换失败' };
  }

  await prisma.$transaction([
    prisma.profileChangeRequest.update({
      where: { id: requestId },
      data: {
        status: nextStatus,
        approvedAt: new Date(),
      },
    }),
    prisma.profileChangeAuditRecord.create({
      data: {
        requestId,
        userId,
        action: ProfileChangeAction.APPROVE,
        fromStatus: request.status,
        toStatus: nextStatus,
        comment: comment || '审核通过',
      },
    }),
  ]);

  revalidatePath('/profile-change');
  revalidatePath('/dashboard');
  return { success: true };
}

const ProfileChangeRejectionReasonSchema = z.object({
  category: z.string().min(1, '问题分类不能为空'),
  reason: z.string().min(1, '问题描述不能为空'),
  suggestion: z.string().optional(),
});

export async function rejectProfileChange(
  requestId: string, 
  userId: string, 
  rejectionReasons: { category: string; reason: string; suggestion?: string }[],
  teamId?: string
) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canRejectProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限驳回资料变更申请' };
  }

  if (!rejectionReasons || rejectionReasons.length === 0) {
    return { success: false, error: '请至少提供一项驳回原因' };
  }

  for (const reason of rejectionReasons) {
    const parsed = ProfileChangeRejectionReasonSchema.safeParse(reason);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || '驳回原因格式错误' };
    }
  }

  const request = await prisma.profileChangeRequest.findUnique({
    where: { id: requestId },
    select: { status: true, teamId: true },
  });

  if (!request) {
    return { success: false, error: '资料变更申请不存在' };
  }

  if (request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该资料变更申请' };
  }

  if (!canTransitionProfileChange(request.status, ProfileChangeAction.REJECT)) {
    return { success: false, error: '当前状态无法驳回' };
  }

  const nextStatus = getNextProfileChangeStatus(request.status, ProfileChangeAction.REJECT);
  if (!nextStatus) {
    return { success: false, error: '状态转换失败' };
  }

  await prisma.$transaction([
    prisma.profileChangeRequest.update({
      where: { id: requestId },
      data: {
        status: nextStatus,
        rejectedAt: new Date(),
      },
    }),
    prisma.profileChangeAuditRecord.create({
      data: {
        requestId,
        userId,
        action: ProfileChangeAction.REJECT,
        fromStatus: request.status,
        toStatus: nextStatus,
        comment: `驳回原因: ${rejectionReasons.length} 项`,
      },
    }),
    ...rejectionReasons.map((r) =>
      prisma.profileChangeRejectionReason.create({
        data: {
          requestId,
          category: r.category.trim(),
          reason: r.reason.trim(),
          suggestion: r.suggestion?.trim() || null,
        },
      })
    ),
  ]);

  revalidatePath('/profile-change');
  revalidatePath('/dashboard');
  return { success: true };
}

export async function resubmitProfileChange(requestId: string, userId: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canSubmitProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限重新提交资料变更申请' };
  }

  const request = await prisma.profileChangeRequest.findUnique({
    where: { id: requestId },
    select: { status: true, teamId: true },
  });

  if (!request) {
    return { success: false, error: '资料变更申请不存在' };
  }

  if (request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该资料变更申请' };
  }

  if (!canTransitionProfileChange(request.status, ProfileChangeAction.RESUBMIT)) {
    return { success: false, error: '当前状态无法重新提交' };
  }

  const unresolvedReasons = await prisma.profileChangeRejectionReason.count({
    where: { requestId, isResolved: false },
  });

  if (unresolvedReasons > 0) {
    return { success: false, error: '还有未解决的驳回原因' };
  }

  const nextStatus = getNextProfileChangeStatus(request.status, ProfileChangeAction.RESUBMIT);
  if (!nextStatus) {
    return { success: false, error: '状态转换失败' };
  }

  await prisma.$transaction([
    prisma.profileChangeRequest.update({
      where: { id: requestId },
      data: {
        status: nextStatus,
        submittedAt: new Date(),
      },
    }),
    prisma.profileChangeAuditRecord.create({
      data: {
        requestId,
        userId,
        action: ProfileChangeAction.RESUBMIT,
        fromStatus: request.status,
        toStatus: nextStatus,
        comment: '重新提交资料变更申请',
      },
    }),
  ]);

  revalidatePath('/profile-change');
  revalidatePath('/dashboard');
  return { success: true };
}

export async function resolveProfileChangeRejectionReason(reasonId: string, userId: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canEditProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限处理驳回原因' };
  }

  const rejectionReason = await prisma.profileChangeRejectionReason.findUnique({
    where: { id: reasonId },
    include: {
      request: {
        select: { teamId: true },
      },
    },
  });

  if (!rejectionReason) {
    return { success: false, error: '驳回原因不存在' };
  }

  if (rejectionReason.request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权处理该驳回原因' };
  }

  await prisma.profileChangeRejectionReason.update({
    where: { id: reasonId },
    data: { isResolved: true },
  });

  revalidatePath('/profile-change');
  return { success: true };
}

export async function getProfileChangeDetail(requestId: string, userId: string, teamId?: string) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canViewProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限查看资料变更申请' };
  }

  const request = await prisma.profileChangeRequest.findUnique({
    where: { id: requestId },
    include: {
      basicInfoChanges: true,
      businessInfoChanges: true,
      qualificationChanges: true,
      bankInfoChanges: true,
      auditRecords: {
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { name: true } } },
      },
      rejectionReasons: {
        orderBy: { createdAt: 'desc' },
      },
      user: { select: { name: true } },
    },
  });

  if (!request) {
    return { success: false, error: '资料变更申请不存在' };
  }

  if (request.teamId !== teamInfo.teamId) {
    return { success: false, error: '无权访问该资料变更申请' };
  }

  return { success: true, data: request };
}

export async function getProfileChangeList(userId: string, teamId?: string, status?: ProfileChangeStatus) {
  const teamInfo = await getUserTeamInfo(userId, teamId);

  if (!teamInfo) {
    return { success: false, error: '用户不属于该团队' };
  }

  if (!canViewProfileChange(teamInfo.role)) {
    return { success: false, error: '无权限查看资料变更申请列表' };
  }

  const where: any = {
    teamId: teamInfo.teamId,
  };
  if (status) {
    where.status = status;
  }

  const requests = await prisma.profileChangeRequest.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { name: true } },
    },
  });

  return { success: true, data: requests };
}
