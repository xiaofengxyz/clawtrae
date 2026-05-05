import { describe, it, expect } from 'vitest'
import {
  isOverLimit,
  isApproachingLimit,
  calculateUsagePercentage,
  getCurrentMonthRange,
  getNextBillingDate,
} from './utils'

describe('utils', () => {
  describe('isOverLimit', () => {
    it('should return false when used is less than limit', () => {
      expect(isOverLimit(50, 100)).toBe(false)
      expect(isOverLimit(99, 100)).toBe(false)
    })

    it('should return true when used equals limit (boundary case)', () => {
      expect(isOverLimit(100, 100)).toBe(true)
    })

    it('should return true when used is greater than limit', () => {
      expect(isOverLimit(101, 100)).toBe(true)
      expect(isOverLimit(200, 100)).toBe(true)
    })

    it('should return false when limit is zero or negative', () => {
      expect(isOverLimit(100, 0)).toBe(false)
      expect(isOverLimit(100, -1)).toBe(false)
    })

    it('should handle decimal values correctly', () => {
      expect(isOverLimit(99.9, 100)).toBe(false)
      expect(isOverLimit(100.0, 100)).toBe(true)
      expect(isOverLimit(100.1, 100)).toBe(true)
    })
  })

  describe('isApproachingLimit', () => {
    it('should return true when used is within threshold range (80% by default)', () => {
      expect(isApproachingLimit(80, 100)).toBe(true)
      expect(isApproachingLimit(90, 100)).toBe(true)
      expect(isApproachingLimit(99, 100)).toBe(true)
    })

    it('should return false when used is below threshold', () => {
      expect(isApproachingLimit(50, 100)).toBe(false)
      expect(isApproachingLimit(79, 100)).toBe(false)
    })

    it('should return false when used equals or exceeds limit (boundary case)', () => {
      expect(isApproachingLimit(100, 100)).toBe(false)
      expect(isApproachingLimit(101, 100)).toBe(false)
    })

    it('should return false when limit is zero or negative', () => {
      expect(isApproachingLimit(50, 0)).toBe(false)
      expect(isApproachingLimit(50, -100)).toBe(false)
    })

    it('should respect custom threshold', () => {
      expect(isApproachingLimit(50, 100, 0.5)).toBe(true)
      expect(isApproachingLimit(49, 100, 0.5)).toBe(false)
      expect(isApproachingLimit(99, 100, 0.5)).toBe(true)
      expect(isApproachingLimit(100, 100, 0.5)).toBe(false)
    })

    it('should return false when threshold is invalid', () => {
      expect(isApproachingLimit(80, 100, 0)).toBe(false)
      expect(isApproachingLimit(80, 100, -0.1)).toBe(false)
      expect(isApproachingLimit(80, 100, 1.1)).toBe(false)
    })

    it('should handle decimal values correctly', () => {
      expect(isApproachingLimit(79.9, 100)).toBe(false)
      expect(isApproachingLimit(80.0, 100)).toBe(true)
      expect(isApproachingLimit(99.9, 100)).toBe(true)
    })

    it('should handle threshold boundary with custom value', () => {
      expect(isApproachingLimit(50, 100, 0.5)).toBe(true)
      expect(isApproachingLimit(49.99, 100, 0.5)).toBe(false)
    })
  })

  describe('calculateUsagePercentage', () => {
    it('should calculate percentage correctly', () => {
      expect(calculateUsagePercentage(50, 100)).toBe(50)
      expect(calculateUsagePercentage(75, 100)).toBe(75)
      expect(calculateUsagePercentage(100, 100)).toBe(100)
    })

    it('should cap at 100% when usage exceeds limit', () => {
      expect(calculateUsagePercentage(150, 100)).toBe(100)
      expect(calculateUsagePercentage(200, 100)).toBe(100)
    })

    it('should return 0 when limit is zero or negative', () => {
      expect(calculateUsagePercentage(50, 0)).toBe(0)
      expect(calculateUsagePercentage(50, -100)).toBe(0)
    })

    it('should handle decimal values correctly', () => {
      expect(calculateUsagePercentage(33.33, 100)).toBeCloseTo(33.33)
      expect(calculateUsagePercentage(66.666, 100)).toBeCloseTo(66.67)
    })
  })

  describe('getCurrentMonthRange', () => {
    it('should return valid date range for current month', () => {
      const { start, end } = getCurrentMonthRange()
      const now = new Date()

      expect(start.getFullYear()).toBe(now.getFullYear())
      expect(start.getMonth()).toBe(now.getMonth())
      expect(start.getDate()).toBe(1)
      expect(start.getHours()).toBe(0)
      expect(start.getMinutes()).toBe(0)
      expect(start.getSeconds()).toBe(0)

      expect(end.getFullYear()).toBe(now.getFullYear())
      expect(end.getMonth()).toBe(now.getMonth())
      expect(end.getHours()).toBe(23)
      expect(end.getMinutes()).toBe(59)
      expect(end.getSeconds()).toBe(59)
    })
  })

  describe('getNextBillingDate', () => {
    it('should return date one month after input', () => {
      const date = new Date(2024, 0, 15)
      const nextDate = getNextBillingDate(date)

      expect(nextDate.getFullYear()).toBe(2024)
      expect(nextDate.getMonth()).toBe(1)
      expect(nextDate.getDate()).toBe(15)
    })

    it('should handle year transition correctly', () => {
      const date = new Date(2024, 11, 15)
      const nextDate = getNextBillingDate(date)

      expect(nextDate.getFullYear()).toBe(2025)
      expect(nextDate.getMonth()).toBe(0)
    })
  })
})
