import {
  ReconciliationDifference,
  ProcessingRule,
  DifferenceType,
  DifferenceSeverity,
  DifferenceStatus,
  BatchOperationResult,
  Id,
} from '../types';

export interface RuleMatchResult {
  matched: boolean;
  reason?: string;
}

export const matchesRule = (
  difference: ReconciliationDifference,
  rule: ProcessingRule
): RuleMatchResult => {
  if (!rule.isActive) {
    return { matched: false, reason: 'Rule is not active' };
  }

  const { criteria } = rule;

  if (criteria.type && criteria.type.length > 0) {
    if (!criteria.type.includes(difference.type)) {
      return { matched: false, reason: `Type ${difference.type} does not match criteria` };
    }
  }

  if (criteria.severity && criteria.severity.length > 0) {
    if (!criteria.severity.includes(difference.severity)) {
      return { matched: false, reason: `Severity ${difference.severity} does not match criteria` };
    }
  }

  if (criteria.status && criteria.status.length > 0) {
    if (!criteria.status.includes(difference.status)) {
      return { matched: false, reason: `Status ${difference.status} does not match criteria` };
    }
  }

  const absAmount = Math.abs(difference.amount);
  if (criteria.minAmount !== undefined && absAmount < criteria.minAmount) {
    return {
      matched: false,
      reason: `Amount ${absAmount} is less than minimum ${criteria.minAmount}`,
    };
  }
  if (criteria.maxAmount !== undefined && absAmount > criteria.maxAmount) {
    return {
      matched: false,
      reason: `Amount ${absAmount} is greater than maximum ${criteria.maxAmount}`,
    };
  }

  if (criteria.descriptionContains && criteria.descriptionContains.length > 0) {
    const description = difference.description.toLowerCase();
    const matches = criteria.descriptionContains.some((keyword) =>
      description.includes(keyword.toLowerCase())
    );
    if (!matches) {
      return {
        matched: false,
        reason: `Description does not contain any of: ${criteria.descriptionContains.join(', ')}`,
      };
    }
  }

  return { matched: true };
};

export const findMatchingRules = (
  difference: ReconciliationDifference,
  rules: ProcessingRule[]
): ProcessingRule[] => {
  return rules
    .filter((rule) => rule.isActive)
    .filter((rule) => matchesRule(difference, rule).matched)
    .sort((a, b) => a.priority - b.priority);
};

export const findFirstMatchingRule = (
  difference: ReconciliationDifference,
  rules: ProcessingRule[]
): ProcessingRule | null => {
  const matches = findMatchingRules(difference, rules);
  return matches[0] || null;
};

export const getDifferencesMatchingRule = (
  differences: ReconciliationDifference[],
  rule: ProcessingRule
): ReconciliationDifference[] => {
  return differences.filter((diff) => matchesRule(diff, rule).matched);
};

export const getDifferencesMatchingRules = (
  differences: ReconciliationDifference[],
  rules: ProcessingRule[]
): Map<Id, ReconciliationDifference[]> => {
  const result = new Map<Id, ReconciliationDifference[]>();
  const activeRules = rules.filter((r) => r.isActive);
  
  activeRules.forEach((rule) => {
    const matching = differences.filter((diff) => matchesRule(diff, rule).matched);
    result.set(rule.id, matching);
  });
  
  return result;
};

export const getRuleApplicationPreview = (
  rule: ProcessingRule,
  differences: ReconciliationDifference[]
): {
  affectedCount: number;
  affectedIds: Id[];
  totalAmount: number;
  byType: Map<DifferenceType, number>;
  bySeverity: Map<DifferenceSeverity, number>;
} => {
  const affected = getDifferencesMatchingRule(differences, rule);
  
  const byType = new Map<DifferenceType, number>();
  const bySeverity = new Map<DifferenceSeverity, number>();
  let totalAmount = 0;
  
  affected.forEach((diff) => {
    totalAmount += Math.abs(diff.amount);
    byType.set(diff.type, (byType.get(diff.type) || 0) + 1);
    bySeverity.set(diff.severity, (bySeverity.get(diff.severity) || 0) + 1);
  });
  
  return {
    affectedCount: affected.length,
    affectedIds: affected.map((d) => d.id),
    totalAmount,
    byType,
    bySeverity,
  };
};

export const validateRule = (rule: Partial<ProcessingRule>): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!rule.name || rule.name.trim().length === 0) {
    errors.push('Rule name is required');
  } else if (rule.name.length > 100) {
    warnings.push('Rule name should be less than 100 characters');
  }

  if (rule.criteria) {
    if (rule.criteria.minAmount !== undefined && rule.criteria.minAmount < 0) {
      errors.push('Minimum amount cannot be negative');
    }
    if (rule.criteria.maxAmount !== undefined && rule.criteria.maxAmount < 0) {
      errors.push('Maximum amount cannot be negative');
    }
    if (
      rule.criteria.minAmount !== undefined &&
      rule.criteria.maxAmount !== undefined &&
      rule.criteria.minAmount > rule.criteria.maxAmount
    ) {
      errors.push('Minimum amount cannot be greater than maximum amount');
    }
  }

  if (rule.action) {
    if (rule.action.type === 'assign' && !rule.action.assignee) {
      errors.push('Assignee is required for assign action');
    }
    if (
      rule.action.type === 'mark_resolved' &&
      rule.action.resolutionType === undefined
    ) {
      errors.push('Resolution type is required for mark_resolved action');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
};
