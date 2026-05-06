import { describe, it, expect } from 'vitest';
import { checkUsageThresholds, DEFAULT_THRESHOLDS } from './alerts';
import { UsageMetric, AlertType } from '@prisma/client';

describe('checkUsageThresholds', () => {
  const metric = UsageMetric.API_CALLS;
  const softLimit = 8000;
  const hardLimit = 10000;

  it('should return normal when usage is below all thresholds', () => {
    const result = checkUsageThresholds(metric, 5000, softLimit, hardLimit, 0);
    
    expect(result.crossedThresholds).toHaveLength(0);
    expect(result.shouldCreateAlert).toBe(false);
    expect(result.alertType).toBeUndefined();
  });

  it('should detect crossing 50% threshold', () => {
    const result = checkUsageThresholds(metric, 6000, softLimit, hardLimit, 4000);
    
    expect(result.crossedThresholds).toContain(0.5);
    expect(result.shouldCreateAlert).toBe(true);
    expect(result.alertType).toBe(AlertType.USAGE_THRESHOLD);
  });

  it('should detect crossing 75% threshold', () => {
    const result = checkUsageThresholds(metric, 8000, softLimit, hardLimit, 7000);
    
    expect(result.crossedThresholds).toContain(0.75);
    expect(result.shouldCreateAlert).toBe(true);
  });

  it('should detect crossing soft limit', () => {
    const result = checkUsageThresholds(metric, 8500, softLimit, hardLimit, 7500);
    
    expect(result.shouldCreateAlert).toBe(true);
    expect(result.alertType).toBe(AlertType.USAGE_THRESHOLD);
    expect(result.alertMessage).toContain('Soft limit exceeded');
  });

  it('should detect crossing hard limit', () => {
    const result = checkUsageThresholds(metric, 10500, softLimit, hardLimit, 9500);
    
    expect(result.crossedThresholds).toContain(1.0);
    expect(result.shouldCreateAlert).toBe(true);
    expect(result.alertType).toBe(AlertType.OVER_LIMIT);
    expect(result.alertMessage).toContain('Hard limit exceeded');
  });

  it('should not alert when usage has not crossed new threshold', () => {
    const result = checkUsageThresholds(metric, 6000, softLimit, hardLimit, 5500);
    
    expect(result.crossedThresholds).toHaveLength(0);
    expect(result.shouldCreateAlert).toBe(false);
  });

  it('should return correct usage values in result', () => {
    const currentUsage = 6500;
    const result = checkUsageThresholds(metric, currentUsage, softLimit, hardLimit, 0);
    
    expect(result.metric).toBe(metric);
    expect(result.currentUsage).toBe(currentUsage);
    expect(result.softLimit).toBe(softLimit);
    expect(result.hardLimit).toBe(hardLimit);
  });
});

describe('DEFAULT_THRESHOLDS', () => {
  it('should contain expected threshold percentages', () => {
    expect(DEFAULT_THRESHOLDS).toEqual([0.5, 0.75, 0.9, 1.0]);
  });
});
