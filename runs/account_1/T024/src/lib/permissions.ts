import { TeamRole, Permission } from '@prisma/client';

const rolePermissions: Record<TeamRole, Permission[]> = {
  [TeamRole.OWNER]: [
    Permission.VIEW_ONBOARDING,
    Permission.EDIT_ONBOARDING,
    Permission.SUBMIT_ONBOARDING,
    Permission.REVIEW_ONBOARDING,
    Permission.APPROVE_ONBOARDING,
    Permission.REJECT_ONBOARDING,
    Permission.VIEW_PROFILE_CHANGE,
    Permission.EDIT_PROFILE_CHANGE,
    Permission.SUBMIT_PROFILE_CHANGE,
    Permission.REVIEW_PROFILE_CHANGE,
    Permission.APPROVE_PROFILE_CHANGE,
    Permission.REJECT_PROFILE_CHANGE,
    Permission.MANAGE_TEAM,
  ],
  [TeamRole.ADMIN]: [
    Permission.VIEW_ONBOARDING,
    Permission.EDIT_ONBOARDING,
    Permission.SUBMIT_ONBOARDING,
    Permission.REVIEW_ONBOARDING,
    Permission.APPROVE_ONBOARDING,
    Permission.REJECT_ONBOARDING,
    Permission.VIEW_PROFILE_CHANGE,
    Permission.EDIT_PROFILE_CHANGE,
    Permission.SUBMIT_PROFILE_CHANGE,
    Permission.REVIEW_PROFILE_CHANGE,
    Permission.APPROVE_PROFILE_CHANGE,
    Permission.REJECT_PROFILE_CHANGE,
    Permission.MANAGE_TEAM,
  ],
  [TeamRole.AUDITOR]: [
    Permission.VIEW_ONBOARDING,
    Permission.REVIEW_ONBOARDING,
    Permission.APPROVE_ONBOARDING,
    Permission.REJECT_ONBOARDING,
    Permission.VIEW_PROFILE_CHANGE,
    Permission.REVIEW_PROFILE_CHANGE,
    Permission.APPROVE_PROFILE_CHANGE,
    Permission.REJECT_PROFILE_CHANGE,
  ],
  [TeamRole.MEMBER]: [
    Permission.VIEW_ONBOARDING,
    Permission.EDIT_ONBOARDING,
    Permission.SUBMIT_ONBOARDING,
    Permission.VIEW_PROFILE_CHANGE,
    Permission.EDIT_PROFILE_CHANGE,
    Permission.SUBMIT_PROFILE_CHANGE,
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

export function canEditProfileChange(role: TeamRole): boolean {
  return hasPermission(role, Permission.EDIT_PROFILE_CHANGE);
}

export function canSubmitProfileChange(role: TeamRole): boolean {
  return hasPermission(role, Permission.SUBMIT_PROFILE_CHANGE);
}

export function canReviewProfileChange(role: TeamRole): boolean {
  return hasPermission(role, Permission.REVIEW_PROFILE_CHANGE);
}

export function canApproveProfileChange(role: TeamRole): boolean {
  return hasPermission(role, Permission.APPROVE_PROFILE_CHANGE);
}

export function canRejectProfileChange(role: TeamRole): boolean {
  return hasPermission(role, Permission.REJECT_PROFILE_CHANGE);
}

export function canViewProfileChange(role: TeamRole): boolean {
  return hasPermission(role, Permission.VIEW_PROFILE_CHANGE);
}
