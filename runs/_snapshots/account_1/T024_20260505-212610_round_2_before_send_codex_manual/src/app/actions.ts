'use server';

import { revalidatePath } from 'next/cache';
import prisma from '../lib/prisma';
import { canTransition, getNextStatus } from '../lib/state-machine';
import { 
  canEditOnboarding, 
  canSubmitOnboarding, 
  canReviewOnboarding,
  canApproveOnboarding,
  canRejectOnboarding,
  canViewOnboarding
} from '../lib/permissions';
import { OnboardingStatus, AuditAction, TeamRole } from '@prisma/client';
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

async function getUserRole(userId: string): Promise<TeamRole | null> {
  const member = await prisma.teamMember.findFirst({
    where: { userId },
    select: { role: true },
  });
  return member?.role ?? null;
}

export async function createOnboarding(userId: string, carrierName?: string) {
  const role = await getUserRole(userId);
  
  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canEditOnboarding(role)) {
    return { success: false, error: '无权限创建入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.create({
    data: {
      carrierName,
      status: OnboardingStatus.DRAFT,
      createdBy: userId,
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
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canEditOnboarding(role)) {
    return { success: false, error: '无权限编辑基本信息' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: parsed.data.onboardingId },
    select: { status: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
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
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canEditOnboarding(role)) {
    return { success: false, error: '无权限编辑工商信息' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: parsed.data.onboardingId },
    select: { status: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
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
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canEditOnboarding(role)) {
    return { success: false, error: '无权限编辑资质信息' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: parsed.data.onboardingId },
    select: { status: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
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
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canEditOnboarding(role)) {
    return { success: false, error: '无权限编辑银行信息' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: parsed.data.onboardingId },
    select: { status: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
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

export async function submitOnboarding(onboardingId: string, userId: string) {
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canSubmitOnboarding(role)) {
    return { success: false, error: '无权限提交入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    select: { status: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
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

export async function reviewOnboarding(onboardingId: string, userId: string) {
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canReviewOnboarding(role)) {
    return { success: false, error: '无权限审核入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    select: { status: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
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

export async function approveOnboarding(onboardingId: string, userId: string, comment?: string) {
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canApproveOnboarding(role)) {
    return { success: false, error: '无权限通过入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    select: { status: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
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

export async function rejectOnboarding(
  onboardingId: string, 
  userId: string, 
  rejectionReasons: { category: string; reason: string; suggestion?: string }[]
) {
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canRejectOnboarding(role)) {
    return { success: false, error: '无权限驳回入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    select: { status: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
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
          category: r.category,
          reason: r.reason,
          suggestion: r.suggestion,
        },
      })
    ),
  ]);

  revalidatePath('/onboarding');
  revalidatePath('/dashboard');
  return { success: true };
}

export async function resubmitOnboarding(onboardingId: string, userId: string) {
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canSubmitOnboarding(role)) {
    return { success: false, error: '无权限重新提交入驻申请' };
  }

  const onboarding = await prisma.carrierOnboarding.findUnique({
    where: { id: onboardingId },
    select: { status: true },
  });

  if (!onboarding) {
    return { success: false, error: '入驻申请不存在' };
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

export async function resolveRejectionReason(reasonId: string, userId: string) {
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canEditOnboarding(role)) {
    return { success: false, error: '无权限处理驳回原因' };
  }

  await prisma.rejectionReason.update({
    where: { id: reasonId },
    data: { isResolved: true },
  });

  revalidatePath('/onboarding');
  return { success: true };
}

export async function getOnboardingDetail(onboardingId: string, userId: string) {
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canViewOnboarding(role)) {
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

  return { success: true, data: onboarding };
}

export async function getOnboardingList(userId: string, status?: OnboardingStatus) {
  const role = await getUserRole(userId);

  if (!role) {
    return { success: false, error: '用户不属于任何团队' };
  }

  if (!canViewOnboarding(role)) {
    return { success: false, error: '无权限查看入驻申请列表' };
  }

  const where: any = {};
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
