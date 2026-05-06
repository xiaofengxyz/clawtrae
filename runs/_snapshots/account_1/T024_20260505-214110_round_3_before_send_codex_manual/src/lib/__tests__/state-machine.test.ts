import { describe, it, expect } from 'vitest';
import { 
  canTransition, 
  getNextStatus, 
  getAvailableActions,
  getStatusLabel,
  getActionLabel,
  isEditableStatus,
  isFinalStatus
} from '../state-machine';
import { OnboardingStatus, AuditAction } from '@prisma/client';

describe('state-machine', () => {
  describe('canTransition', () => {
    it('should allow DRAFT -> SUBMITTED via SUBMIT action', () => {
      expect(canTransition(OnboardingStatus.DRAFT, AuditAction.SUBMIT)).toBe(true);
    });

    it('should allow SUBMITTED -> UNDER_REVIEW via REVIEW action', () => {
      expect(canTransition(OnboardingStatus.SUBMITTED, AuditAction.REVIEW)).toBe(true);
    });

    it('should allow UNDER_REVIEW -> APPROVED via APPROVE action', () => {
      expect(canTransition(OnboardingStatus.UNDER_REVIEW, AuditAction.APPROVE)).toBe(true);
    });

    it('should allow SUBMITTED -> REJECTED via REJECT action', () => {
      expect(canTransition(OnboardingStatus.SUBMITTED, AuditAction.REJECT)).toBe(true);
    });

    it('should allow UNDER_REVIEW -> REJECTED via REJECT action', () => {
      expect(canTransition(OnboardingStatus.UNDER_REVIEW, AuditAction.REJECT)).toBe(true);
    });

    it('should allow REJECTED -> SUBMITTED via RESUBMIT action', () => {
      expect(canTransition(OnboardingStatus.REJECTED, AuditAction.RESUBMIT)).toBe(true);
    });

    it('should not allow invalid transitions', () => {
      expect(canTransition(OnboardingStatus.DRAFT, AuditAction.APPROVE)).toBe(false);
      expect(canTransition(OnboardingStatus.APPROVED, AuditAction.SUBMIT)).toBe(false);
      expect(canTransition(OnboardingStatus.UNDER_REVIEW, AuditAction.SUBMIT)).toBe(false);
    });
  });

  describe('getNextStatus', () => {
    it('should return correct next status for valid transitions', () => {
      expect(getNextStatus(OnboardingStatus.DRAFT, AuditAction.SUBMIT)).toBe(OnboardingStatus.SUBMITTED);
      expect(getNextStatus(OnboardingStatus.SUBMITTED, AuditAction.REVIEW)).toBe(OnboardingStatus.UNDER_REVIEW);
      expect(getNextStatus(OnboardingStatus.UNDER_REVIEW, AuditAction.APPROVE)).toBe(OnboardingStatus.APPROVED);
      expect(getNextStatus(OnboardingStatus.SUBMITTED, AuditAction.REJECT)).toBe(OnboardingStatus.REJECTED);
      expect(getNextStatus(OnboardingStatus.REJECTED, AuditAction.RESUBMIT)).toBe(OnboardingStatus.SUBMITTED);
    });

    it('should return null for invalid transitions', () => {
      expect(getNextStatus(OnboardingStatus.DRAFT, AuditAction.APPROVE)).toBeNull();
      expect(getNextStatus(OnboardingStatus.APPROVED, AuditAction.SUBMIT)).toBeNull();
    });
  });

  describe('getAvailableActions', () => {
    it('should return correct available actions for each status', () => {
      expect(getAvailableActions(OnboardingStatus.DRAFT)).toEqual([AuditAction.SUBMIT]);
      expect(getAvailableActions(OnboardingStatus.SUBMITTED)).toEqual([AuditAction.REVIEW, AuditAction.REJECT]);
      expect(getAvailableActions(OnboardingStatus.UNDER_REVIEW)).toEqual([AuditAction.APPROVE, AuditAction.REJECT]);
      expect(getAvailableActions(OnboardingStatus.APPROVED)).toEqual([]);
      expect(getAvailableActions(OnboardingStatus.REJECTED)).toEqual([AuditAction.RESUBMIT]);
    });
  });

  describe('getStatusLabel', () => {
    it('should return correct Chinese labels', () => {
      expect(getStatusLabel(OnboardingStatus.DRAFT)).toBe('草稿');
      expect(getStatusLabel(OnboardingStatus.SUBMITTED)).toBe('已提交');
      expect(getStatusLabel(OnboardingStatus.UNDER_REVIEW)).toBe('审核中');
      expect(getStatusLabel(OnboardingStatus.APPROVED)).toBe('已通过');
      expect(getStatusLabel(OnboardingStatus.REJECTED)).toBe('已驳回');
    });
  });

  describe('getActionLabel', () => {
    it('should return correct Chinese labels', () => {
      expect(getActionLabel(AuditAction.SUBMIT)).toBe('提交申请');
      expect(getActionLabel(AuditAction.REVIEW)).toBe('开始审核');
      expect(getActionLabel(AuditAction.APPROVE)).toBe('通过审核');
      expect(getActionLabel(AuditAction.REJECT)).toBe('驳回申请');
      expect(getActionLabel(AuditAction.RESUBMIT)).toBe('重新提交');
    });
  });

  describe('isEditableStatus', () => {
    it('should return true for editable statuses', () => {
      expect(isEditableStatus(OnboardingStatus.DRAFT)).toBe(true);
      expect(isEditableStatus(OnboardingStatus.REJECTED)).toBe(true);
    });

    it('should return false for non-editable statuses', () => {
      expect(isEditableStatus(OnboardingStatus.SUBMITTED)).toBe(false);
      expect(isEditableStatus(OnboardingStatus.UNDER_REVIEW)).toBe(false);
      expect(isEditableStatus(OnboardingStatus.APPROVED)).toBe(false);
    });
  });

  describe('isFinalStatus', () => {
    it('should return true only for APPROVED status', () => {
      expect(isFinalStatus(OnboardingStatus.APPROVED)).toBe(true);
      expect(isFinalStatus(OnboardingStatus.DRAFT)).toBe(false);
      expect(isFinalStatus(OnboardingStatus.SUBMITTED)).toBe(false);
      expect(isFinalStatus(OnboardingStatus.UNDER_REVIEW)).toBe(false);
      expect(isFinalStatus(OnboardingStatus.REJECTED)).toBe(false);
    });
  });
});
