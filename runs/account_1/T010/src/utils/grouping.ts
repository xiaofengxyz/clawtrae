import {
  ReconciliationDifference,
  DifferenceGroup,
  ProcessingRule,
  DifferenceType,
  DifferenceSeverity,
  DifferenceStatus,
  Id,
} from '../types';

export const groupDifferencesByType = (
  differences: ReconciliationDifference[]
): Map<DifferenceType, ReconciliationDifference[]> => {
  const groups = new Map<DifferenceType, ReconciliationDifference[]>();
  
  differences.forEach((diff) => {
    const existing = groups.get(diff.type) || [];
    groups.set(diff.type, [...existing, diff]);
  });
  
  return groups;
};

export const groupDifferencesBySeverity = (
  differences: ReconciliationDifference[]
): Map<DifferenceSeverity, ReconciliationDifference[]> => {
  const groups = new Map<DifferenceSeverity, ReconciliationDifference[]>();
  
  differences.forEach((diff) => {
    const existing = groups.get(diff.severity) || [];
    groups.set(diff.severity, [...existing, diff]);
  });
  
  return groups;
};

export const groupDifferencesByStatus = (
  differences: ReconciliationDifference[]
): Map<DifferenceStatus, ReconciliationDifference[]> => {
  const groups = new Map<DifferenceStatus, ReconciliationDifference[]>();
  
  differences.forEach((diff) => {
    const existing = groups.get(diff.status) || [];
    groups.set(diff.status, [...existing, diff]);
  });
  
  return groups;
};

export const groupDifferencesByAmountRange = (
  differences: ReconciliationDifference[],
  ranges: { min: number; max: number; label: string }[]
): Map<string, ReconciliationDifference[]> => {
  const groups = new Map<string, ReconciliationDifference[]>();
  
  ranges.forEach((range) => {
    groups.set(range.label, []);
  });
  
  differences.forEach((diff) => {
    const amount = Math.abs(diff.amount);
    const matchingRange = ranges.find((r) => amount >= r.min && amount < r.max);
    if (matchingRange) {
      const existing = groups.get(matchingRange.label) || [];
      groups.set(matchingRange.label, [...existing, diff]);
    }
  });
  
  return groups;
};

export const matchDifferenceToGroup = (
  difference: ReconciliationDifference,
  group: DifferenceGroup
): boolean => {
  const { criteria } = group;
  
  if (criteria.type && !criteria.type.includes(difference.type)) {
    return false;
  }
  
  if (criteria.severity && !criteria.severity.includes(difference.severity)) {
    return false;
  }
  
  if (criteria.status && !criteria.status.includes(difference.status)) {
    return false;
  }
  
  const absAmount = Math.abs(difference.amount);
  if (criteria.minAmount !== undefined && absAmount < criteria.minAmount) {
    return false;
  }
  if (criteria.maxAmount !== undefined && absAmount > criteria.maxAmount) {
    return false;
  }
  
  return true;
};

export const autoGroupDifferences = (
  differences: ReconciliationDifference[],
  groups: DifferenceGroup[]
): Map<Id, ReconciliationDifference[]> => {
  const result = new Map<Id, ReconciliationDifference[]>();
  const autoGroups = groups.filter((g) => g.isAutoGroup);
  
  autoGroups.forEach((group) => {
    result.set(group.id, []);
  });
  
  const ungrouped: ReconciliationDifference[] = [];
  
  differences.forEach((diff) => {
    let matched = false;
    for (const group of autoGroups) {
      if (matchDifferenceToGroup(diff, group)) {
        const existing = result.get(group.id) || [];
        result.set(group.id, [...existing, diff]);
        matched = true;
        break;
      }
    }
    if (!matched) {
      ungrouped.push(diff);
    }
  });
  
  if (ungrouped.length > 0) {
    result.set('ungrouped', ungrouped);
  }
  
  return result;
};

export const calculateGroupStats = (
  group: DifferenceGroup,
  differences: ReconciliationDifference[]
): {
  totalAmount: number;
  differenceCount: number;
  byType: Map<DifferenceType, number>;
  bySeverity: Map<DifferenceSeverity, number>;
  byStatus: Map<DifferenceStatus, number>;
} => {
  const groupDifferences = differences.filter((d) => group.differenceIds.includes(d.id));
  
  const byType = new Map<DifferenceType, number>();
  const bySeverity = new Map<DifferenceSeverity, number>();
  const byStatus = new Map<DifferenceStatus, number>();
  
  let totalAmount = 0;
  
  groupDifferences.forEach((diff) => {
    totalAmount += Math.abs(diff.amount);
    
    byType.set(diff.type, (byType.get(diff.type) || 0) + 1);
    bySeverity.set(diff.severity, (bySeverity.get(diff.severity) || 0) + 1);
    byStatus.set(diff.status, (byStatus.get(diff.status) || 0) + 1);
  });
  
  return {
    totalAmount,
    differenceCount: groupDifferences.length,
    byType,
    bySeverity,
    byStatus,
  };
};

export const mergeGroups = (
  targetGroup: DifferenceGroup,
  sourceGroups: DifferenceGroup[]
): DifferenceGroup => {
  const allDifferenceIds = [
    ...targetGroup.differenceIds,
    ...sourceGroups.flatMap((g) => g.differenceIds),
  ];
  
  const uniqueIds = [...new Set(allDifferenceIds)];
  
  return {
    ...targetGroup,
    differenceIds: uniqueIds,
    differenceCount: uniqueIds.length,
    updatedAt: new Date().toISOString(),
  };
};
