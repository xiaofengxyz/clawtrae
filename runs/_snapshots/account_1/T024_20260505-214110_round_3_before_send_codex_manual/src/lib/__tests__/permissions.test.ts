import { describe, it, expect } from 'vitest';
import { 
  hasPermission,
  getRolePermissions,
  canEditOnboarding,
  canSubmitOnboarding,
  canReviewOnboarding,
  canApproveOnboarding,
  canRejectOnboarding,
  canViewOnboarding
} from '../permissions';
import { TeamRole, Permission } from '@prisma/client';

describe('permissions', () => {
  describe('role permission matrix', () => {
    it('OWNER should have all permissions', () => {
      const permissions = getRolePermissions(TeamRole.OWNER);
      expect(permissions).toContain(Permission.VIEW_ONBOARDING);
      expect(permissions).toContain(Permission.EDIT_ONBOARDING);
      expect(permissions).toContain(Permission.SUBMIT_ONBOARDING);
      expect(permissions).toContain(Permission.REVIEW_ONBOARDING);
      expect(permissions).toContain(Permission.APPROVE_ONBOARDING);
      expect(permissions).toContain(Permission.REJECT_ONBOARDING);
      expect(permissions).toContain(Permission.MANAGE_TEAM);
    });

    it('ADMIN should have all permissions', () => {
      const permissions = getRolePermissions(TeamRole.ADMIN);
      expect(permissions).toContain(Permission.VIEW_ONBOARDING);
      expect(permissions).toContain(Permission.EDIT_ONBOARDING);
      expect(permissions).toContain(Permission.SUBMIT_ONBOARDING);
      expect(permissions).toContain(Permission.REVIEW_ONBOARDING);
      expect(permissions).toContain(Permission.APPROVE_ONBOARDING);
      expect(permissions).toContain(Permission.REJECT_ONBOARDING);
      expect(permissions).toContain(Permission.MANAGE_TEAM);
    });

    it('AUDITOR should have review-related permissions only', () => {
      const permissions = getRolePermissions(TeamRole.AUDITOR);
      expect(permissions).toContain(Permission.VIEW_ONBOARDING);
      expect(permissions).toContain(Permission.REVIEW_ONBOARDING);
      expect(permissions).toContain(Permission.APPROVE_ONBOARDING);
      expect(permissions).toContain(Permission.REJECT_ONBOARDING);
      expect(permissions).not.toContain(Permission.EDIT_ONBOARDING);
      expect(permissions).not.toContain(Permission.SUBMIT_ONBOARDING);
      expect(permissions).not.toContain(Permission.MANAGE_TEAM);
    });

    it('MEMBER should have basic permissions only', () => {
      const permissions = getRolePermissions(TeamRole.MEMBER);
      expect(permissions).toContain(Permission.VIEW_ONBOARDING);
      expect(permissions).toContain(Permission.EDIT_ONBOARDING);
      expect(permissions).toContain(Permission.SUBMIT_ONBOARDING);
      expect(permissions).not.toContain(Permission.REVIEW_ONBOARDING);
      expect(permissions).not.toContain(Permission.APPROVE_ONBOARDING);
      expect(permissions).not.toContain(Permission.REJECT_ONBOARDING);
      expect(permissions).not.toContain(Permission.MANAGE_TEAM);
    });
  });

  describe('hasPermission', () => {
    it('should return true for valid role-permission combination', () => {
      expect(hasPermission(TeamRole.OWNER, Permission.APPROVE_ONBOARDING)).toBe(true);
      expect(hasPermission(TeamRole.AUDITOR, Permission.REJECT_ONBOARDING)).toBe(true);
      expect(hasPermission(TeamRole.MEMBER, Permission.EDIT_ONBOARDING)).toBe(true);
    });

    it('should return false for invalid role-permission combination', () => {
      expect(hasPermission(TeamRole.MEMBER, Permission.APPROVE_ONBOARDING)).toBe(false);
      expect(hasPermission(TeamRole.AUDITOR, Permission.EDIT_ONBOARDING)).toBe(false);
      expect(hasPermission(TeamRole.MEMBER, Permission.MANAGE_TEAM)).toBe(false);
    });
  });

  describe('canEditOnboarding', () => {
    it('should return true for roles with edit permission', () => {
      expect(canEditOnboarding(TeamRole.OWNER)).toBe(true);
      expect(canEditOnboarding(TeamRole.ADMIN)).toBe(true);
      expect(canEditOnboarding(TeamRole.MEMBER)).toBe(true);
    });

    it('should return false for roles without edit permission', () => {
      expect(canEditOnboarding(TeamRole.AUDITOR)).toBe(false);
    });
  });

  describe('canSubmitOnboarding', () => {
    it('should return true for roles with submit permission', () => {
      expect(canSubmitOnboarding(TeamRole.OWNER)).toBe(true);
      expect(canSubmitOnboarding(TeamRole.ADMIN)).toBe(true);
      expect(canSubmitOnboarding(TeamRole.MEMBER)).toBe(true);
    });

    it('should return false for roles without submit permission', () => {
      expect(canSubmitOnboarding(TeamRole.AUDITOR)).toBe(false);
    });
  });

  describe('canReviewOnboarding', () => {
    it('should return true for roles with review permission', () => {
      expect(canReviewOnboarding(TeamRole.OWNER)).toBe(true);
      expect(canReviewOnboarding(TeamRole.ADMIN)).toBe(true);
      expect(canReviewOnboarding(TeamRole.AUDITOR)).toBe(true);
    });

    it('should return false for roles without review permission', () => {
      expect(canReviewOnboarding(TeamRole.MEMBER)).toBe(false);
    });
  });

  describe('canApproveOnboarding', () => {
    it('should return true for roles with approve permission', () => {
      expect(canApproveOnboarding(TeamRole.OWNER)).toBe(true);
      expect(canApproveOnboarding(TeamRole.ADMIN)).toBe(true);
      expect(canApproveOnboarding(TeamRole.AUDITOR)).toBe(true);
    });

    it('should return false for roles without approve permission', () => {
      expect(canApproveOnboarding(TeamRole.MEMBER)).toBe(false);
    });
  });

  describe('canRejectOnboarding', () => {
    it('should return true for roles with reject permission', () => {
      expect(canRejectOnboarding(TeamRole.OWNER)).toBe(true);
      expect(canRejectOnboarding(TeamRole.ADMIN)).toBe(true);
      expect(canRejectOnboarding(TeamRole.AUDITOR)).toBe(true);
    });

    it('should return false for roles without reject permission', () => {
      expect(canRejectOnboarding(TeamRole.MEMBER)).toBe(false);
    });
  });

  describe('canViewOnboarding', () => {
    it('should return true for all roles', () => {
      expect(canViewOnboarding(TeamRole.OWNER)).toBe(true);
      expect(canViewOnboarding(TeamRole.ADMIN)).toBe(true);
      expect(canViewOnboarding(TeamRole.AUDITOR)).toBe(true);
      expect(canViewOnboarding(TeamRole.MEMBER)).toBe(true);
    });
  });
});
