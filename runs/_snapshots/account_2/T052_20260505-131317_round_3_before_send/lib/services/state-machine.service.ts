import { SubscriptionStatus, InvoiceStatus, AlertStatus, AlertLevel } from '@prisma/client';
import { ConflictError, SubscriptionError, BillingError } from '../errors';

export type StateTransition<T extends string> = {
  from: T | T[];
  to: T;
  condition?: () => boolean;
  description?: string;
};

export class StateMachine<T extends string> {
  private transitions: Map<string, Set<T>> = new Map();
  private transitionDescriptions: Map<string, string> = new Map();

  constructor(transitions: StateTransition<T>[]) {
    for (const t of transitions) {
      const fromStates = Array.isArray(t.from) ? t.from : [t.from];
      for (const from of fromStates) {
        const key = `${from}:${t.to}`;
        if (!this.transitions.has(from)) {
          this.transitions.set(from, new Set());
        }
        this.transitions.get(from)!.add(t.to);
        if (t.description) {
          this.transitionDescriptions.set(key, t.description);
        }
      }
    }
  }

  canTransition(from: T, to: T): boolean {
    const allowed = this.transitions.get(from);
    return allowed !== undefined && allowed.has(to);
  }

  assertCanTransition(from: T, to: T, errorMessage?: string): void {
    if (!this.canTransition(from, to)) {
      throw new ConflictError(
        errorMessage || `Cannot transition from ${from} to ${to}`
      );
    }
  }

  getAvailableTransitions(from: T): T[] {
    const allowed = this.transitions.get(from);
    return allowed ? Array.from(allowed) : [];
  }

  getTransitionDescription(from: T, to: T): string | undefined {
    return this.transitionDescriptions.get(`${from}:${to}`);
  }
}

export const SubscriptionStateMachine = new StateMachine<SubscriptionStatus>([
  {
    from: SubscriptionStatus.PENDING,
    to: SubscriptionStatus.ACTIVE,
    description: 'Activate subscription after successful payment',
  },
  {
    from: SubscriptionStatus.PENDING,
    to: SubscriptionStatus.CANCELLED,
    description: 'Cancel pending subscription',
  },
  {
    from: SubscriptionStatus.ACTIVE,
    to: SubscriptionStatus.SUSPENDED,
    description: 'Suspend active subscription (e.g., non-payment)',
  },
  {
    from: SubscriptionStatus.ACTIVE,
    to: SubscriptionStatus.CANCELLED,
    description: 'Cancel active subscription (takes effect at end of period)',
  },
  {
    from: SubscriptionStatus.SUSPENDED,
    to: SubscriptionStatus.ACTIVE,
    description: 'Reactivate suspended subscription',
  },
  {
    from: SubscriptionStatus.SUSPENDED,
    to: SubscriptionStatus.CANCELLED,
    description: 'Cancel suspended subscription',
  },
  {
    from: SubscriptionStatus.ACTIVE,
    to: SubscriptionStatus.EXPIRED,
    description: 'Subscription expired at end of term',
  },
  {
    from: [SubscriptionStatus.CANCELLED, SubscriptionStatus.EXPIRED, SubscriptionStatus.SUSPENDED],
    to: SubscriptionStatus.PENDING,
    description: 'Create new subscription for team',
  },
]);

export const InvoiceStateMachine = new StateMachine<InvoiceStatus>([
  {
    from: InvoiceStatus.DRAFT,
    to: InvoiceStatus.PENDING,
    description: 'Issue invoice to customer',
  },
  {
    from: InvoiceStatus.DRAFT,
    to: InvoiceStatus.CANCELLED,
    description: 'Cancel draft invoice',
  },
  {
    from: InvoiceStatus.PENDING,
    to: InvoiceStatus.PAID,
    description: 'Invoice paid successfully',
  },
  {
    from: InvoiceStatus.PENDING,
    to: InvoiceStatus.OVERDUE,
    description: 'Invoice past due date',
  },
  {
    from: InvoiceStatus.PENDING,
    to: InvoiceStatus.CANCELLED,
    description: 'Cancel pending invoice',
  },
  {
    from: InvoiceStatus.OVERDUE,
    to: InvoiceStatus.PAID,
    description: 'Overdue invoice paid',
  },
  {
    from: InvoiceStatus.OVERDUE,
    to: InvoiceStatus.CANCELLED,
    description: 'Cancel overdue invoice (write-off)',
  },
]);

export const AlertStateMachine = new StateMachine<AlertStatus>([
  {
    from: AlertStatus.PENDING,
    to: AlertStatus.SENT,
    description: 'Alert notification sent',
  },
  {
    from: AlertStatus.PENDING,
    to: AlertStatus.ACKNOWLEDGED,
    description: 'Alert acknowledged by user',
  },
  {
    from: AlertStatus.PENDING,
    to: AlertStatus.RESOLVED,
    description: 'Alert resolved without acknowledgement',
  },
  {
    from: AlertStatus.SENT,
    to: AlertStatus.ACKNOWLEDGED,
    description: 'User acknowledged the alert',
  },
  {
    from: AlertStatus.SENT,
    to: AlertStatus.RESOLVED,
    description: 'Alert condition resolved',
  },
  {
    from: AlertStatus.ACKNOWLEDGED,
    to: AlertStatus.RESOLVED,
    description: 'Alert condition resolved after acknowledgement',
  },
]);

export function validateSubscriptionTransition(
  from: SubscriptionStatus,
  to: SubscriptionStatus
): void {
  if (!SubscriptionStateMachine.canTransition(from, to)) {
    throw new SubscriptionError(
      `Invalid subscription state transition: ${from} -> ${to}`,
      from
    );
  }
}

export function validateInvoiceTransition(
  from: InvoiceStatus,
  to: InvoiceStatus
): void {
  if (!InvoiceStateMachine.canTransition(from, to)) {
    throw new BillingError(
      `Invalid invoice state transition: ${from} -> ${to}`,
      { from, to }
    );
  }
}

export function validateAlertTransition(
  from: AlertStatus,
  to: AlertStatus
): void {
  if (!AlertStateMachine.canTransition(from, to)) {
    throw new ConflictError(
      `Invalid alert state transition: ${from} -> ${to}`
    );
  }
}

export function getAlertLevelForPercentage(percentage: number | null): AlertLevel | null {
  if (percentage === null) return null;
  if (percentage >= 100) return AlertLevel.CRITICAL;
  if (percentage >= 90) return AlertLevel.CRITICAL;
  if (percentage >= 70) return AlertLevel.WARNING;
  return AlertLevel.INFO;
}

export function getPriorityForLevel(level: AlertLevel): number {
  const priorities: Record<AlertLevel, number> = {
    [AlertLevel.INFO]: 0,
    [AlertLevel.WARNING]: 1,
    [AlertLevel.CRITICAL]: 2,
  };
  return priorities[level];
}

export function shouldSendAlert(
  level: AlertLevel,
  lastSentAt?: Date | null,
  cooldownHours: number = 24
): boolean {
  if (!lastSentAt) return true;
  
  const now = new Date();
  const cooldownMs = cooldownHours * 60 * 60 * 1000;
  const sinceLastSent = now.getTime() - lastSentAt.getTime();
  
  if (level === AlertLevel.CRITICAL) {
    return sinceLastSent > cooldownMs / 4;
  }
  
  if (level === AlertLevel.WARNING) {
    return sinceLastSent > cooldownMs / 2;
  }
  
  return sinceLastSent > cooldownMs;
}
