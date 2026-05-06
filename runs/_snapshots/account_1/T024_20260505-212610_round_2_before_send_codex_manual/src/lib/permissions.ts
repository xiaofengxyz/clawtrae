import { TeamRole, Permission } from '@prisma/client';

const rolePermissions: Record<TeamRole, Permission[]> = {
  [TeamRole.OWNER]: [
    Permission.VIEW_ONBOARDING,
    Permission.EDIT_ONBOARDING,
    Permission.SUBMIT_ONBOARDING,
    Permission.REVIEW_ONBOARDING,
    Permission.APPROVE_ONBOARDING,
    Permission.REJECT_ONBOARDING,
    Permission.MANAGE_TEAM,
  ],
  [TeamRole.ADMIN]: [
    Permission.VIEW_ONBOARDING,
    Permission.EDIT_ONBOARDING,
    Permission.SUBMIT_ONBOARDING,
    Permission.REVIEW_ONBOARDING,
    Permission.APPROVE_ONBOARDING,
    Permission.REJECT_ONBOARDING,
    Permission.MANAGE_TEAM,
  ],
  [TeamRole.AUDITOR]: [
    Permission.VIEW_ONBOARDING,
    Permission.REVIEW_ONBOARDING,
    Permission.APPROVE_ONBOARDING,
    Permission.REJECT_ONBOARDING,
  ],
  [TeamRole.MEMBER]: [
    Permission.VIEW_ONBOARDING,
    Permission.EDIT_ONBOARDING,
    Permission.SUBMIT_ONBOARDING,
  ],
};

export function hasPermission(role: TeamRole, permission: Permission): boolean {
  return rolePermissions[role]?.includes(permission) ?? false;
}

export function getRolePermissions(role: TeamRole): Permission[] {
  return rolePermissions[role] ?? [];
}

export function canEditOnboarding(role: TeamRole): boolean {
  return hasPermission(role, Permission.EDIT_ONBOARDING);
}

export function canSubmitOnboarding(role: TeamRole): boolean {
  return hasPermission(role, Permission.SUBMIT_ONBOARDING);
}

export function canReviewOnboarding(role: TeamRole): boolean {
  return hasPermission(role, Permission.REVIEW_ONBOARDING);
}

export function canApproveOnboarding(role: TeamRole): boolean {
  return hasPermission(role, Permission.APPROVE_ONBOARDING);
}

export function canRejectOnboarding(role: TeamRole): boolean {
  return hasPermission(role, Permission.REJECT_ONBOARDING);
}

export function canViewOnboarding(role: TeamRole): boolean {
  return hasPermission(role, Permission.VIEW_ONBOARDING);
}
