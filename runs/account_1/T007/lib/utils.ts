export function getCurrentMonthRange(): { start: Date; end: Date } {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), 1)
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
  return { start, end }
}

export function getNextBillingDate(currentDate: Date): Date {
  const nextMonth = new Date(currentDate)
  nextMonth.setMonth(nextMonth.getMonth() + 1)
  return nextMonth
}

export function formatCurrency(amount: number, currency: string = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
  }).format(amount)
}

export function calculateUsagePercentage(used: number, limit: number): number {
  if (limit <= 0) return 0
  return Math.min((used / limit) * 100, 100)
}

export function isOverLimit(used: number, limit: number): boolean {
  if (limit <= 0) return false
  return used >= limit
}

export function isApproachingLimit(
  used: number, 
  limit: number, 
  threshold: number = 0.8
): boolean {
  if (limit <= 0) return false
  if (threshold <= 0 || threshold > 1) return false
  
  const approachingThreshold = limit * threshold
  return used >= approachingThreshold && used < limit
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 15)
}
