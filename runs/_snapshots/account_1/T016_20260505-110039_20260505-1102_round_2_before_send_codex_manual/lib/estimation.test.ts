import { describe, it, expect } from 'vitest';
import { calculateOverageCharge, estimateEndOfPeriodCost } from './estimation';

describe('calculateOverageCharge', () => {
  it('should return 0 when usage is within included units', () => {
    const result = calculateOverageCharge(5000, 10000, 0.001);
    expect(result).toBe(0);
  });

  it('should calculate overage charge when usage exceeds included units', () => {
    const result = calculateOverageCharge(15000, 10000, 0.001);
    expect(result).toBe(5);
  });

  it('should handle exact boundary case', () => {
    const result = calculateOverageCharge(10000, 10000, 0.001);
    expect(result).toBe(0);
  });

  it('should handle tiered pricing when provided', () => {
    const tieredPricing = [
      { upTo: 1000, price: 0.01 },
      { upTo: 4000, price: 0.005 },
    ];

    const result = calculateOverageCharge(15000, 10000, 0.001, tieredPricing);
    
    const expected = (1000 * 0.01) + (4000 * 0.005);
    expect(result).toBe(expected);
  });

  it('should use last tier price for usage beyond all tiers', () => {
    const tieredPricing = [
      { upTo: 1000, price: 0.01 },
      { upTo: 2000, price: 0.005 },
    ];

    const result = calculateOverageCharge(15000, 10000, 0.001, tieredPricing);
    
    const expected = (1000 * 0.01) + (2000 * 0.005) + (2000 * 0.005);
    expect(result).toBe(expected);
  });
});

describe('estimateEndOfPeriodCost', () => {
  it('should estimate cost based on current burn rate', () => {
    const result = estimateEndOfPeriodCost(100, 10, 20);
    
    const dailyRate = 100 / 10;
    const expected = 100 + (dailyRate * 20);
    expect(result).toBe(expected);
  });

  it('should return current cost when days elapsed is 0', () => {
    const result = estimateEndOfPeriodCost(100, 0, 20);
    expect(result).toBe(100);
  });

  it('should return current cost when days remaining is 0', () => {
    const result = estimateEndOfPeriodCost(100, 10, 0);
    expect(result).toBe(100);
  });

  it('should handle decimal values correctly', () => {
    const result = estimateEndOfPeriodCost(150.5, 15, 15);
    
    const dailyRate = 150.5 / 15;
    const expected = 150.5 + (dailyRate * 15);
    expect(result).toBe(expected);
  });
});
