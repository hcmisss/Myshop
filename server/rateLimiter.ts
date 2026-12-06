export interface WindowLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export interface LockoutCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface FailureRecordResult {
  locked: boolean;
  failures: number;
  retryAfterSeconds: number;
}

interface WindowEntry {
  timestamps: number[];
  maxWindowMs: number;
}

interface LockoutEntry {
  failures: number;
  lockedUntil: number;
  lastFailureAt: number;
}

export interface RateLimiterOptions {
  cleanupIntervalMs?: number;
  nowFn?: () => number;
}

/**
 * In-memory sliding-window rate limiter and brute-force lockout tracker
 * with periodic background cleanup to prevent unbounded memory growth.
 */
export class InMemoryRateLimiter {
  private readonly windows = new Map<string, WindowEntry>();
  private readonly lockouts = new Map<string, LockoutEntry>();
  private readonly now: () => number;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: RateLimiterOptions = {}) {
    this.now = options.nowFn ?? (() => Date.now());
    const intervalMs = options.cleanupIntervalMs ?? 5 * 60 * 1000;
    if (intervalMs > 0) {
      this.cleanupTimer = setInterval(() => this.cleanup(), intervalMs);
      this.cleanupTimer.unref?.();
    }
  }

  /**
   * Check and consume one request within a sliding window [now - windowMs, now].
   */
  checkWindowLimit(key: string, maxRequests: number, windowMs: number): WindowLimitResult {
    const currentTime = this.now();
    const cutoff = currentTime - windowMs;
    const entry = this.windows.get(key) ?? { timestamps: [], maxWindowMs: windowMs };
    entry.maxWindowMs = Math.max(entry.maxWindowMs, windowMs);
    entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

    if (entry.timestamps.length >= maxRequests) {
      const oldestInWindow = entry.timestamps[0] ?? currentTime;
      const retryMs = Math.max(1000, oldestInWindow + windowMs - currentTime);
      this.windows.set(key, entry);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
        remaining: 0,
      };
    }

    entry.timestamps.push(currentTime);
    this.windows.set(key, entry);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, maxRequests - entry.timestamps.length),
    };
  }

  /**
   * Check whether a key is currently locked out due to consecutive failures.
   */
  checkLockout(key: string): LockoutCheckResult {
    const entry = this.lockouts.get(key);
    if (!entry) return { allowed: true, retryAfterSeconds: 0 };

    const currentTime = this.now();
    if (entry.lockedUntil > currentTime) {
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil((entry.lockedUntil - currentTime) / 1000),
      };
    }

    if (entry.lockedUntil !== 0 && entry.lockedUntil <= currentTime) {
      this.lockouts.delete(key);
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  /**
   * Record a failed attempt; locks the key for lockoutMs once maxFailures is reached.
   */
  recordFailure(key: string, maxFailures: number, lockoutMs: number): FailureRecordResult {
    const currentTime = this.now();
    const existing = this.lockouts.get(key);
    const entry: LockoutEntry =
      existing && (existing.lockedUntil === 0 || existing.lockedUntil > currentTime)
        ? existing
        : { failures: 0, lockedUntil: 0, lastFailureAt: currentTime };

    entry.failures += 1;
    entry.lastFailureAt = currentTime;

    if (entry.failures >= maxFailures) {
      entry.lockedUntil = currentTime + lockoutMs;
      this.lockouts.set(key, entry);
      return {
        locked: true,
        failures: entry.failures,
        retryAfterSeconds: Math.ceil(lockoutMs / 1000),
      };
    }

    this.lockouts.set(key, entry);
    return {
      locked: false,
      failures: entry.failures,
      retryAfterSeconds: 0,
    };
  }

  clearFailures(key: string): void {
    this.lockouts.delete(key);
  }

  cleanup(): void {
    const currentTime = this.now();

    for (const [key, entry] of this.windows.entries()) {
      const cutoff = currentTime - entry.maxWindowMs;
      const fresh = entry.timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        this.windows.delete(key);
      } else {
        entry.timestamps = fresh;
      }
    }

    const staleFailureAgeMs = 60 * 60 * 1000;
    for (const [key, entry] of this.lockouts.entries()) {
      const expiredLock = entry.lockedUntil > 0 && entry.lockedUntil <= currentTime;
      const staleUnfilled =
        entry.lockedUntil === 0 && currentTime - entry.lastFailureAt > staleFailureAgeMs;
      if (expiredLock || staleUnfilled) {
        this.lockouts.delete(key);
      }
    }
  }

  getStats(): { windowKeys: number; lockoutKeys: number } {
    return {
      windowKeys: this.windows.size,
      lockoutKeys: this.lockouts.size,
    };
  }

  stop(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }
}
