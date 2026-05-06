import { OnboardingStatus, AuditAction, ProfileChangeStatus, ProfileChangeAction } from '@prisma/client';

type StateTransition = {
  from: OnboardingStatus[];
  to: OnboardingStatus;
  action: AuditAction;
};

type ProfileChangeStateTransition = {
  from: ProfileChangeStatus[];
  to: ProfileChangeStatus;
  action: ProfileChangeAction;
};

const stateTransitions: StateTransition[] = [
  {
    from: [OnboardingStatus.DRAFT],
    to: OnboardingStatus.SUBMITTED,
    action: AuditAction.SUBMIT,
  },
  {
    from: [OnboardingStatus.SUBMITTED],
    to: OnboardingStatus.UNDER_REVIEW,
    action: AuditAction.REVIEW,
  },
  {
    from: [OnboardingStatus.UNDER_REVIEW],
    to: OnboardingStatus.APPROVED,
    action: AuditAction.APPROVE,
  },
  {
    from: [OnboardingStatus.SUBMITTED, OnboardingStatus.UNDER_REVIEW],
    to: OnboardingStatus.REJECTED,
    action: AuditAction.REJECT,
  },
  {
    from: [OnboardingStatus.REJECTED],
    to: OnboardingStatus.SUBMITTED,
    action: AuditAction.RESUBMIT,
  },
];

const profileChangeStateTransitions: ProfileChangeStateTransition[] = [
  {
    from: [ProfileChangeStatus.DRAFT],
    to: ProfileChangeStatus.SUBMITTED,
    action: ProfileChangeAction.SUBMIT,
  },
  {
    from: [ProfileChangeStatus.SUBMITTED],
    to: ProfileChangeStatus.UNDER_REVIEW,
    action: ProfileChangeAction.REVIEW,
  },
  {
    from: [ProfileChangeStatus.UNDER_REVIEW],
    to: ProfileChangeStatus.APPROVED,
    action: ProfileChangeAction.APPROVE,
  },
  {
    from: [ProfileChangeStatus.SUBMITTED, ProfileChangeStatus.UNDER_REVIEW],
    to: ProfileChangeStatus.REJECTED,
    action: ProfileChangeAction.REJECT,
  },
  {
    from: [ProfileChangeStatus.REJECTED],
    to: ProfileChangeStatus.SUBMITTED,
    action: ProfileChangeAction.RESUBMIT,
  },
];

export function canTransition(
  currentStatus: OnboardingStatus,
  action: AuditAction
): boolean {
  return stateTransitions.some(
    (transition) =>
      transition.action === action &&
      transition.from.includes(currentStatus)
  );
}

export function canTransitionProfileChange(
  currentStatus: ProfileChangeStatus,
  action: ProfileChangeAction
): boolean {
  return profileChangeStateTransitions.some(
    (transition) =>
      transition.action === action &&
      transition.from.includes(currentStatus)
  );
}

export function getNextStatus(
  currentStatus: OnboardingStatus,
  action: AuditAction
): OnboardingStatus | null {
  const transition = stateTransitions.find(
    (t) => t.action === action && t.from.includes(currentStatus)
  );
  return transition ? transition.to : null;
}

export function getNextProfileChangeStatus(
  currentStatus: ProfileChangeStatus,
  action: ProfileChangeAction
): ProfileChangeStatus | null {
  const transition = profileChangeStateTransitions.find(
    (t) => t.action === action && t.from.includes(currentStatus)
  );
  return transition ? transition.to : null;
}

export function getAvailableActions(
  currentStatus: OnboardingStatus
): AuditAction[] {
  return stateTransitions
    .filter((t) => t.from.includes(currentStatus))
    .map((t) => t.action);
}

export function getAvailableProfileChangeActions(
  currentStatus: ProfileChangeStatus
): ProfileChangeAction[] {
  return profileChangeStateTransitions
    .filter((t) => t.from.includes(currentStatus))
    .map((t) => t.action);
}

export function getStatusLabel(status: OnboardingStatus): string {
  const labels: Record<OnboardingStatus, string> = {
    [OnboardingStatus.DRAFT]: '草稿',
    [OnboardingStatus.SUBMITTED]: '已提交',
    [OnboardingStatus.UNDER_REVIEW]: '审核中',
    [OnboardingStatus.APPROVED]: '已通过',
    [OnboardingStatus.REJECTED]: '已驳回',
  };
  return labels[status];
}

export function getProfileChangeStatusLabel(status: ProfileChangeStatus): string {
  const labels: Record<ProfileChangeStatus, string> = {
    [ProfileChangeStatus.DRAFT]: '草稿',
    [ProfileChangeStatus.SUBMITTED]: '已提交',
    [ProfileChangeStatus.UNDER_REVIEW]: '审核中',
    [ProfileChangeStatus.APPROVED]: '已通过',
    [ProfileChangeStatus.REJECTED]: '已驳回',
  };
  return labels[status];
}

export function getActionLabel(action: AuditAction): string {
  const labels: Record<AuditAction, string> = {
    [AuditAction.SUBMIT]: '提交申请',
    [AuditAction.REVIEW]: '开始审核',
    [AuditAction.APPROVE]: '通过审核',
    [AuditAction.REJECT]: '驳回申请',
    [AuditAction.RESUBMIT]: '重新提交',
  };
  return labels[action];
}

export function getProfileChangeActionLabel(action: ProfileChangeAction): string {
  const labels: Record<ProfileChangeAction, string> = {
    [ProfileChangeAction.SUBMIT]: '提交申请',
    [ProfileChangeAction.REVIEW]: '开始审核',
    [ProfileChangeAction.APPROVE]: '通过审核',
    [ProfileChangeAction.REJECT]: '驳回申请',
    [ProfileChangeAction.RESUBMIT]: '重新提交',
  };
  return labels[action];
}

export function isEditableStatus(status: OnboardingStatus): boolean {
  return status === OnboardingStatus.DRAFT || status === OnboardingStatus.REJECTED;
}

export function isEditableProfileChangeStatus(status: ProfileChangeStatus): boolean {
  return status === ProfileChangeStatus.DRAFT || status === ProfileChangeStatus.REJECTED;
}

export function isFinalStatus(status: OnboardingStatus): boolean {
  return status === OnboardingStatus.APPROVED;
}

export function isFinalProfileChangeStatus(status: ProfileChangeStatus): boolean {
  return status === ProfileChangeStatus.APPROVED;
}
