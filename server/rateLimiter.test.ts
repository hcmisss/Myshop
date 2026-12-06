import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryRateLimiter } from './rateLimiter';

describe('InMemoryRateLimiter', () => {
  it('enforces sliding window limits and resets after window passes', () => {
    let now = 1_000_000;
    const limiter = new InMemoryRateLimiter({ cleanupIntervalMs: 0, nowFn: () => now });

    const r1 = limiter.checkWindowLimit('otp:09120000001', 2, 60_000);
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);

    now += 10_000;
    const r2 = limiter.checkWindowLimit('otp:09120000001', 2, 60_000);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);

    now += 5_000;
    const r3 = limiter.checkWindowLimit('otp:09120000001', 2, 60_000);
    assert.equal(r3.allowed, false);
    assert.ok(r3.retryAfterSeconds >= 44 && r3.retryAfterSeconds <= 46);

    // Advance past first timestamp window
    now += 46_000;
    const r4 = limiter.checkWindowLimit('otp:09120000001', 2, 60_000);
    assert.equal(r4.allowed, true);
  });

  it('locks out after 5 consecutive failures and clears on success or expiry', () => {
    let now = 5_000_000;
    const limiter = new InMemoryRateLimiter({ cleanupIntervalMs: 0, nowFn: () => now });
    const key = 'login:09121112233:127.0.0.1';

    for (let i = 1; i <= 4; i++) {
      const res = limiter.recordFailure(key, 5, 15 * 60 * 1000);
      assert.equal(res.locked, false);
      assert.equal(res.failures, i);
      assert.equal(limiter.checkLockout(key).allowed, true);
    }

    const fifth = limiter.recordFailure(key, 5, 15 * 60 * 1000);
    assert.equal(fifth.locked, true);
    assert.equal(fifth.retryAfterSeconds, 900);

    const blocked = limiter.checkLockout(key);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.retryAfterSeconds, 900);

    // Advance past 15-minute lockout
    now += 15 * 60 * 1000 + 1;
    assert.equal(limiter.checkLockout(key).allowed, true);

    // clearFailures resets counter immediately
    limiter.recordFailure(key, 5, 15 * 60 * 1000);
    limiter.clearFailures(key);
    assert.equal(limiter.getStats().lockoutKeys, 0);
  });

  it('prunes expired window and lockout entries during cleanup()', () => {
    let now = 10_000_000;
    const limiter = new InMemoryRateLimiter({ cleanupIntervalMs: 0, nowFn: () => now });

    limiter.checkWindowLimit('coupon:1.2.3.4', 30, 60_000);
    limiter.recordFailure('admin:1.2.3.4', 1, 60_000);
    assert.deepEqual(limiter.getStats(), { windowKeys: 1, lockoutKeys: 1 });

    now += 61_000;
    limiter.cleanup();
    assert.deepEqual(limiter.getStats(), { windowKeys: 0, lockoutKeys: 0 });
  });
});
