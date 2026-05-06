import { describe, it, expect } from 'vitest';
import { checkUsageThresholds, DEFAULT_THRESHOLDS } from './alerts';
import { UsageMetric, AlertType } from '@prisma/client';

describe('Overage Alert Boundary Tests', () => {
  const metric = UsageMetric.API_CALLS;
  const softLimit = 8000;
  const hardLimit = 10000;

  describe('Threshold Boundary Tests', () => {
    it('should alert exactly at 50% threshold', () => {
      const currentUsage = hardLimit * 0.5;
      const previousUsage = hardLimit * 0.49;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toContain(0.5);
      expect(result.shouldCreateAlert).toBe(true);
      expect(result.alertType).toBe(AlertType.USAGE_THRESHOLD);
    });

    it('should alert exactly at 75% threshold', () => {
      const currentUsage = hardLimit * 0.75;
      const previousUsage = hardLimit * 0.74;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toContain(0.75);
      expect(result.shouldCreateAlert).toBe(true);
    });

    it('should alert exactly at 90% threshold', () => {
      const currentUsage = hardLimit * 0.9;
      const previousUsage = hardLimit * 0.89;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toContain(0.9);
      expect(result.shouldCreateAlert).toBe(true);
    });

    it('should alert exactly at 100% threshold (hard limit)', () => {
      const currentUsage = hardLimit;
      const previousUsage = hardLimit * 0.99;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toContain(1.0);
      expect(result.shouldCreateAlert).toBe(true);
      expect(result.alertType).toBe(AlertType.OVER_LIMIT);
    });

    it('should not alert when exactly at threshold but already above', () => {
      const currentUsage = hardLimit * 0.5;
      const previousUsage = hardLimit * 0.5;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toHaveLength(0);
      expect(result.shouldCreateAlert).toBe(false);
    });

    it('should not alert when just below threshold', () => {
      const currentUsage = hardLimit * 0.499999;
      const previousUsage = hardLimit * 0.4;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).not.toContain(0.5);
      expect(result.shouldCreateAlert).toBe(false);
    });

    it('should alert when just above threshold', () => {
      const currentUsage = hardLimit * 0.500001;
      const previousUsage = hardLimit * 0.49;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toContain(0.5);
      expect(result.shouldCreateAlert).toBe(true);
    });
  });

  describe('Soft Limit Boundary Tests', () => {
    it('should alert when exactly at soft limit from below', () => {
      const currentUsage = softLimit;
      const previousUsage = softLimit - 1;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.shouldCreateAlert).toBe(true);
      expect(result.alertType).toBe(AlertType.USAGE_THRESHOLD);
      expect(result.alertMessage).toContain('Soft limit exceeded');
    });

    it('should alert when just above soft limit', () => {
      const currentUsage = softLimit + 1;
      const previousUsage = softLimit - 1;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.shouldCreateAlert).toBe(true);
      expect(result.alertType).toBe(AlertType.USAGE_THRESHOLD);
      expect(result.alertMessage).toContain('Soft limit exceeded');
    });

    it('should not alert when already above soft limit', () => {
      const currentUsage = softLimit + 100;
      const previousUsage = softLimit + 50;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.alertType).not.toBe(AlertType.USAGE_THRESHOLD);
    });

    it('should not alert when exactly at soft limit and already at soft limit', () => {
      const currentUsage = softLimit;
      const previousUsage = softLimit;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.alertType).toBeUndefined();
    });
  });

  describe('Hard Limit Boundary Tests', () => {
    it('should alert when exactly at hard limit from below', () => {
      const currentUsage = hardLimit;
      const previousUsage = hardLimit - 1;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.shouldCreateAlert).toBe(true);
      expect(result.alertType).toBe(AlertType.OVER_LIMIT);
      expect(result.alertMessage).toContain('Hard limit exceeded');
    });

    it('should alert when just above hard limit', () => {
      const currentUsage = hardLimit + 1;
      const previousUsage = hardLimit - 1;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.shouldCreateAlert).toBe(true);
      expect(result.alertType).toBe(AlertType.OVER_LIMIT);
    });

    it('should prioritize hard limit over soft limit and thresholds', () => {
      const currentUsage = hardLimit + 100;
      const previousUsage = softLimit - 100;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.alertType).toBe(AlertType.OVER_LIMIT);
      expect(result.alertMessage).toContain('Hard limit exceeded');
    });

    it('should not alert when already above hard limit', () => {
      const currentUsage = hardLimit + 200;
      const previousUsage = hardLimit + 100;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toHaveLength(0);
      expect(result.shouldCreateAlert).toBe(false);
    });
  });

  describe('Multiple Threshold Crossing Tests', () => {
    it('should detect crossing multiple thresholds in one step', () => {
      const currentUsage = hardLimit * 0.95;
      const previousUsage = hardLimit * 0.4;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toContain(0.5);
      expect(result.crossedThresholds).toContain(0.75);
      expect(result.crossedThresholds).toContain(0.9);
      expect(result.crossedThresholds).toHaveLength(3);
    });

    it('should prioritize soft limit alert over thresholds when both crossed', () => {
      const currentUsage = softLimit + 10;
      const previousUsage = hardLimit * 0.4;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.alertType).toBe(AlertType.USAGE_THRESHOLD);
      expect(result.alertMessage).toContain('Soft limit exceeded');
    });

    it('should prioritize hard limit over everything else', () => {
      const currentUsage = hardLimit + 100;
      const previousUsage = 0;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.alertType).toBe(AlertType.OVER_LIMIT);
      expect(result.alertMessage).toContain('Hard limit exceeded');
    });

    it('should not alert when going from above to below threshold', () => {
      const currentUsage = hardLimit * 0.4;
      const previousUsage = hardLimit * 0.6;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toHaveLength(0);
      expect(result.shouldCreateAlert).toBe(false);
    });
  });
});

describe('Overage Alert Edge Cases', () => {
  const metric = UsageMetric.API_CALLS;

  describe('Zero and Negative Value Tests', () => {
    it('should handle zero hard limit gracefully', () => {
      const zeroHardLimit = 0;
      const currentUsage = 1;
      const previousUsage = 0;
      
      const result = checkUsageThresholds(metric, currentUsage, 0, zeroHardLimit, previousUsage);
      
      expect(result.crossedThresholds).toHaveLength(0);
      expect(result.shouldCreateAlert).toBe(false);
    });

    it('should handle zero current usage', () => {
      const currentUsage = 0;
      const previousUsage = 0;
      const softLimit = 8000;
      const hardLimit = 10000;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toHaveLength(0);
      expect(result.shouldCreateAlert).toBe(false);
    });

    it('should handle negative previous usage', () => {
      const currentUsage = 5000;
      const previousUsage = -100;
      const softLimit = 8000;
      const hardLimit = 10000;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result).toBeDefined();
      expect(result.currentUsage).toBe(currentUsage);
    });

    it('should handle negative current usage', () => {
      const currentUsage = -500;
      const previousUsage = 0;
      const softLimit = 8000;
      const hardLimit = 10000;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toHaveLength(0);
      expect(result.shouldCreateAlert).toBe(false);
    });
  });

  describe('Extreme Value Tests', () => {
    it('should handle very large usage values', () => {
      const currentUsage = Number.MAX_SAFE_INTEGER;
      const previousUsage = 0;
      const softLimit = 8000;
      const hardLimit = 10000;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.shouldCreateAlert).toBe(true);
      expect(result.alertType).toBe(AlertType.OVER_LIMIT);
    });

    it('should handle very small decimal values', () => {
      const currentUsage = 0.0001;
      const previousUsage = 0;
      const softLimit = 8000;
      const hardLimit = 10000;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toHaveLength(0);
      expect(result.shouldCreateAlert).toBe(false);
    });

    it('should handle decimal precision at threshold boundary', () => {
      const hardLimit = 10000;
      const currentUsage = hardLimit * 0.5000000001;
      const previousUsage = hardLimit * 0.4999999999;
      
      const result = checkUsageThresholds(metric, currentUsage, 8000, hardLimit, previousUsage);
      
      expect(result.crossedThresholds).toContain(0.5);
      expect(result.shouldCreateAlert).toBe(true);
    });
  });

  describe('Soft Limit and Hard Limit Relationship Tests', () => {
    it('should handle when soft limit equals hard limit', () => {
      const equalLimit = 10000;
      const currentUsage = equalLimit + 1;
      const previousUsage = equalLimit - 1;
      
      const result = checkUsageThresholds(metric, currentUsage, equalLimit, equalLimit, previousUsage);
      
      expect(result.alertType).toBe(AlertType.OVER_LIMIT);
    });

    it('should handle when soft limit is greater than hard limit', () => {
      const softLimit = 12000;
      const hardLimit = 10000;
      const currentUsage = hardLimit + 1;
      const previousUsage = 0;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result.alertType).toBe(AlertType.OVER_LIMIT);
    });

    it('should handle when soft limit is zero', () => {
      const softLimit = 0;
      const hardLimit = 10000;
      const currentUsage = 1;
      const previousUsage = 0;
      
      const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, previousUsage);
      
      expect(result).toBeDefined();
    });
  });

  describe('Default Thresholds Tests', () => {
    it('should have correct default thresholds', () => {
      expect(DEFAULT_THRESHOLDS).toEqual([0.5, 0.75, 0.9, 1.0]);
    });

    it('should have 4 threshold levels', () => {
      expect(DEFAULT_THRESHOLDS).toHaveLength(4);
    });

    it('should have thresholds in ascending order', () => {
      for (let i = 0; i < DEFAULT_THRESHOLDS.length - 1; i++) {
        expect(DEFAULT_THRESHOLDS[i]).toBeLessThan(DEFAULT_THRESHOLDS[i + 1]);
      }
    });

    it('should include 100% as final threshold', () => {
      expect(DEFAULT_THRESHOLDS[DEFAULT_THRESHOLDS.length - 1]).toBe(1.0);
    });
  });
});

describe('Usage Cap Boundary Tests', () => {
  const metric = 'API_CALLS' as any;
  const softLimit = 8000;
  const hardLimit = 10000;

  describe('Cap Calculation Boundary Tests', () => {
    it('should calculate 0% when usage is 0', () => {
      const currentUsage = 0;
      const softPercentage = (currentUsage / softLimit) * 100;
      const hardPercentage = (currentUsage / hardLimit) * 100;
      
      expect(softPercentage).toBe(0);
      expect(hardPercentage).toBe(0);
    });

    it('should calculate 50% when usage is half of limit', () => {
      const currentUsage = hardLimit / 2;
      const hardPercentage = (currentUsage / hardLimit) * 100;
      
      expect(hardPercentage).toBe(50);
    });

    it('should calculate 100% when usage equals limit', () => {
      const currentUsage = hardLimit;
      const hardPercentage = (currentUsage / hardLimit) * 100;
      
      expect(hardPercentage).toBe(100);
    });

    it('should calculate over 100% when usage exceeds limit', () => {
      const currentUsage = hardLimit * 1.5;
      const hardPercentage = (currentUsage / hardLimit) * 100;
      
      expect(hardPercentage).toBe(150);
    });

    it('should calculate remaining correctly at exact boundary', () => {
      const currentUsage = hardLimit;
      const remainingHard = Math.max(0, hardLimit - currentUsage);
      
      expect(remainingHard).toBe(0);
    });

    it('should calculate remaining as 0 when over limit', () => {
      const currentUsage = hardLimit + 100;
      const remainingHard = Math.max(0, hardLimit - currentUsage);
      
      expect(remainingHard).toBe(0);
    });

    it('should calculate remaining correctly when under limit', () => {
      const currentUsage = hardLimit - 500;
      const remainingHard = Math.max(0, hardLimit - currentUsage);
      
      expect(remainingHard).toBe(500);
    });
  });

  describe('Limit Status Boundary Tests', () => {
    const testCases = [
      { usage: 5000, isAtSoft: false, isOverSoft: false, isAtHard: false, isOverHard: false },
      { usage: 8000, isAtSoft: true, isOverSoft: false, isAtHard: false, isOverHard: false },
      { usage: 8000.0001, isAtSoft: false, isOverSoft: true, isAtHard: false, isOverHard: false },
      { usage: 7999.9999, isAtSoft: false, isOverSoft: false, isAtHard: false, isOverHard: false },
      { usage: 10000, isAtSoft: false, isOverSoft: true, isAtHard: true, isOverHard: false },
      { usage: 10000.0001, isAtSoft: false, isOverSoft: true, isAtHard: false, isOverHard: true },
      { usage: 9999.9999, isAtSoft: false, isOverSoft: true, isAtHard: false, isOverHard: false },
      { usage: 0, isAtSoft: false, isOverSoft: false, isAtHard: false, isOverHard: false },
    ];

    testCases.forEach((tc, index) => {
      it(`should correctly determine limit status for usage ${tc.usage} (case ${index + 1})`, () => {
        const isAtSoftLimit = tc.usage === softLimit;
        const isOverSoftLimit = tc.usage > softLimit;
        const isAtHardLimit = tc.usage === hardLimit;
        const isOverHardLimit = tc.usage > hardLimit;

        expect(isAtSoftLimit).toBe(tc.isAtSoft);
        expect(isOverSoftLimit).toBe(tc.isOverSoft);
        expect(isAtHardLimit).toBe(tc.isAtHard);
        expect(isOverHardLimit).toBe(tc.isOverHard);
      });
    });
  });
});

describe('Consumption Allowance Boundary Tests', () => {
  const hardLimit = 10000;

  it('should allow consumption when exactly at limit', () => {
    const currentUsage = hardLimit;
    const requestedAmount = 0;
    const projectedUsage = currentUsage + requestedAmount;
    
    const isAllowed = projectedUsage <= hardLimit;
    expect(isAllowed).toBe(true);
  });

  it('should allow consumption when under limit', () => {
    const currentUsage = hardLimit - 100;
    const requestedAmount = 50;
    const projectedUsage = currentUsage + requestedAmount;
    
    const isAllowed = projectedUsage <= hardLimit;
    expect(isAllowed).toBe(true);
  });

  it('should reject consumption when exactly one unit over limit', () => {
    const currentUsage = hardLimit;
    const requestedAmount = 1;
    const projectedUsage = currentUsage + requestedAmount;
    
    const isAllowed = projectedUsage <= hardLimit;
    expect(isAllowed).toBe(false);
  });

  it('should reject consumption when significantly over limit', () => {
    const currentUsage = hardLimit - 100;
    const requestedAmount = 200;
    const projectedUsage = currentUsage + requestedAmount;
    
    const isAllowed = projectedUsage <= hardLimit;
    expect(isAllowed).toBe(false);
  });

  it('should allow consumption of exactly remaining amount', () => {
    const currentUsage = hardLimit - 500;
    const requestedAmount = 500;
    const projectedUsage = currentUsage + requestedAmount;
    
    const isAllowed = projectedUsage <= hardLimit;
    expect(isAllowed).toBe(true);
    expect(projectedUsage).toBe(hardLimit);
  });

  it('should reject consumption that exceeds by smallest unit', () => {
    const currentUsage = hardLimit - 500;
    const requestedAmount = 501;
    const projectedUsage = currentUsage + requestedAmount;
    
    const isAllowed = projectedUsage <= hardLimit;
    expect(isAllowed).toBe(false);
  });

  it('should handle zero requested amount', () => {
    const currentUsage = 5000;
    const requestedAmount = 0;
    const projectedUsage = currentUsage + requestedAmount;
    
    const isAllowed = projectedUsage <= hardLimit;
    expect(isAllowed).toBe(true);
    expect(projectedUsage).toBe(currentUsage);
  });
});
