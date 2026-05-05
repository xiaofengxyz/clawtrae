export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  createdAt: number;
}

export interface CacheOptions {
  ttlMs: number;
}

export const DEFAULT_TTL_MS = 5 * 60 * 1000;
export const SHORT_TTL_MS = 30 * 1000;
export const LONG_TTL_MS = 30 * 60 * 1000;

export type CacheKey = string;

export interface CacheInvalidationEvent {
  key: CacheKey;
  pattern?: string;
  reason: 'update' | 'delete' | 'expire' | 'manual';
  timestamp: number;
}

export type InvalidationListener = (event: CacheInvalidationEvent) => void;

export class InMemoryCache {
  private cache: Map<CacheKey, CacheEntry<unknown>> = new Map();
  private listeners: Set<InvalidationListener> = new Set();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(options?: { cleanupIntervalMs?: number }) {
    if (options?.cleanupIntervalMs) {
      this.startCleanup(options.cleanupIntervalMs);
    }
  }

  startCleanup(intervalMs: number = 60 * 1000): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    this.cleanupInterval = setInterval(() => this.cleanupExpired(), intervalMs);
  }

  stopCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  get<T>(key: CacheKey): T | null {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.invalidate(key, 'expire');
      return null;
    }

    return entry.value as T;
  }

  getOrSet<T>(
    key: CacheKey,
    supplier: () => Promise<T>,
    options: CacheOptions = { ttlMs: DEFAULT_TTL_MS }
  ): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== null) {
      return Promise.resolve(cached);
    }

    return supplier().then((value) => {
      this.set(key, value, options);
      return value;
    });
  }

  set<T>(key: CacheKey, value: T, options: CacheOptions = { ttlMs: DEFAULT_TTL_MS }): void {
    const now = Date.now();
    this.cache.set(key, {
      value,
      expiresAt: now + options.ttlMs,
      createdAt: now,
    });
  }

  has(key: CacheKey): boolean {
    const entry = this.cache.get(key);
    if (!entry) {
      return false;
    }
    if (Date.now() > entry.expiresAt) {
      this.invalidate(key, 'expire');
      return false;
    }
    return true;
  }

  invalidate(key: CacheKey, reason: CacheInvalidationEvent['reason'] = 'manual'): boolean {
    const existed = this.cache.has(key);
    this.cache.delete(key);
    this.notifyListeners({
      key,
      reason,
      timestamp: Date.now(),
    });
    return existed;
  }

  invalidatePattern(pattern: string, reason: CacheInvalidationEvent['reason'] = 'manual'): number {
    const regex = this.patternToRegex(pattern);
    const keysToDelete: CacheKey[] = [];

    for (const key of this.cache.keys()) {
      if (regex.test(key)) {
        keysToDelete.push(key);
      }
    }

    for (const key of keysToDelete) {
      this.cache.delete(key);
      this.notifyListeners({
        key,
        pattern,
        reason,
        timestamp: Date.now(),
      });
    }

    return keysToDelete.length;
  }

  invalidateAll(reason: CacheInvalidationEvent['reason'] = 'manual'): number {
    const count = this.cache.size;
    this.cache.clear();
    this.notifyListeners({
      key: '*',
      pattern: '*',
      reason,
      timestamp: Date.now(),
    });
    return count;
  }

  getStats(): {
    size: number;
    keys: CacheKey[];
  } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
    };
  }

  onInvalidate(listener: InvalidationListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private cleanupExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.invalidate(key, 'expire');
      }
    }
  }

  private notifyListeners(event: CacheInvalidationEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
      }
    }
  }

  private patternToRegex(pattern: string): RegExp {
    const escaped = pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    return new RegExp(`^${escaped}$`);
  }
}

export const globalCache = new InMemoryCache({ cleanupIntervalMs: 60 * 1000 });

export function buildCacheKey(...parts: (string | number | null | undefined)[]): string {
  return parts
    .filter((p): p is string | number => p !== null && p !== undefined)
    .map((p) => String(p))
    .join(':');
}

export class CacheInvalidator {
  constructor(private readonly cache: InMemoryCache = globalCache) {}

  invalidateSubscription(teamId: string, subscriptionId?: string): number {
    let count = 0;
    count += this.cache.invalidatePattern(`subscription:${teamId}:*`);
    if (subscriptionId) {
      count += this.cache.invalidate(`subscription:${subscriptionId}`);
    }
    count += this.cache.invalidatePattern(`usage_period:${teamId}:*`);
    count += this.cache.invalidatePattern(`usage_status:${teamId}:*`);
    return count;
  }

  invalidateUsage(teamId: string, periodId?: string): number {
    let count = 0;
    count += this.cache.invalidatePattern(`usage_period:${teamId}:*`);
    if (periodId) {
      count += this.cache.invalidate(`usage_period:${periodId}`);
    }
    count += this.cache.invalidatePattern(`usage_status:${teamId}:*`);
    count += this.cache.invalidatePattern(`billing:${teamId}:*`);
    return count;
  }

  invalidateBilling(teamId: string, invoiceId?: string): number {
    let count = 0;
    count += this.cache.invalidatePattern(`billing:${teamId}:*`);
    count += this.cache.invalidatePattern(`invoice:${teamId}:*`);
    if (invoiceId) {
      count += this.cache.invalidate(`invoice:${invoiceId}`);
    }
    return count;
  }

  invalidateAlerts(teamId: string): number {
    return this.cache.invalidatePattern(`alert:${teamId}:*`);
  }

  invalidateAllForTeam(teamId: string): number {
    let count = 0;
    count += this.invalidateSubscription(teamId);
    count += this.invalidateUsage(teamId);
    count += this.invalidateBilling(teamId);
    count += this.invalidateAlerts(teamId);
    return count;
  }
}

export const cacheInvalidator = new CacheInvalidator();
