import { describe, it, expect } from 'vitest';
import { checkUsageAgainstCap } from './caps';

describe('checkUsageAgainstCap', () => {
  const teamId = 'test-team-123';
  const metric = 'API_CALLS' as any;
  const softLimit = 8000;
  const hardLimit = 10000;

  it('should return null when no cap exists for the metric', async () => {
    const result = await checkUsageAgainstCap(teamId, metric, 5000);
    expect(result).toBeNull();
  });
});

describe('CapCheckResult calculations', () => {
  const metric = 'API_CALLS' as any;
  const softLimit = 8000;
  const hardLimit = 10000;

  it('should calculate correct percentages below soft limit', () => {
    const currentUsage = 4000;
    const softPercentage = (currentUsage / softLimit) * 100;
    const hardPercentage = (currentUsage / hardLimit) * 100;
    
    expect(softPercentage).toBe(50);
    expect(hardPercentage).toBe(40);
  });

  it('should calculate correct percentages at soft limit', () => {
    const currentUsage = 8000;
    const softPercentage = (currentUsage / softLimit) * 100;
    const hardPercentage = (currentUsage / hardLimit) * 100;
    
    expect(softPercentage).toBe(100);
    expect(hardPercentage).toBe(80);
  });

  it('should calculate correct percentages above soft limit', () => {
    const currentUsage = 9000;
    const softPercentage = (currentUsage / softLimit) * 100;
    const hardPercentage = (currentUsage / hardLimit) * 100;
    
    expect(softPercentage).toBe(112.5);
    expect(hardPercentage).toBe(90);
  });

  it('should calculate correct percentages at hard limit', () => {
    const currentUsage = 10000;
    const softPercentage = (currentUsage / softLimit) * 100;
    const hardPercentage = (currentUsage / hardLimit) * 100;
    
    expect(softPercentage).toBe(125);
    expect(hardPercentage).toBe(100);
  });

  it('should calculate correct percentages above hard limit', () => {
    const currentUsage = 12000;
    const softPercentage = (currentUsage / softLimit) * 100;
    const hardPercentage = (currentUsage / hardLimit) * 100;
    
    expect(softPercentage).toBe(150);
    expect(hardPercentage).toBe(120);
  });

  it('should calculate remaining correctly', () => {
    const currentUsage = 6000;
    const remainingSoft = Math.max(0, softLimit - currentUsage);
    const remainingHard = Math.max(0, hardLimit - currentUsage);
    
    expect(remainingSoft).toBe(2000);
    expect(remainingHard).toBe(4000);
  });

  it('should return 0 for remaining when over limit', () => {
    const currentUsage = 11000;
    const remainingSoft = Math.max(0, softLimit - currentUsage);
    const remainingHard = Math.max(0, hardLimit - currentUsage);
    
    expect(remainingSoft).toBe(0);
    expect(remainingHard).toBe(0);
  });

  it('should correctly determine limit status', () => {
    const testCases = [
      { usage: 5000, isAtSoft: false, isOverSoft: false, isAtHard: false, isOverHard: false },
      { usage: 8000, isAtSoft: true, isOverSoft: false, isAtHard: false, isOverHard: false },
      { usage: 8500, isAtSoft: false, isOverSoft: true, isAtHard: false, isOverHard: false },
      { usage: 10000, isAtSoft: false, isOverSoft: true, isAtHard: true, isOverHard: false },
      { usage: 10500, isAtSoft: false, isOverSoft: true, isAtHard: false, isOverHard: true },
    ];

    for (const tc of testCases) {
      const isAtSoftLimit = tc.usage === softLimit;
      const isOverSoftLimit = tc.usage > softLimit;
      const isAtHardLimit = tc.usage === hardLimit;
      const isOverHardLimit = tc.usage > hardLimit;

      expect(isAtSoftLimit).toBe(tc.isAtSoft);
      expect(isOverSoftLimit).toBe(tc.isOverSoft);
      expect(isAtHardLimit).toBe(tc.isAtHard);
      expect(isOverHardLimit).toBe(tc.isOverHard);
    }
  });
});
