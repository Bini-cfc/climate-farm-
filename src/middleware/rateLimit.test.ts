import test from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindowRateLimiter } from './rateLimit';

test('SlidingWindowRateLimiter enforces request limit and recovers after window expires', () => {
  let clock = 10_000;
  const limiter = new SlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 3,
    now: () => clock,
  });

  assert.equal(limiter.check('ip:1.2.3.4').allowed, true);
  assert.equal(limiter.check('ip:1.2.3.4').allowed, true);
  const third = limiter.check('ip:1.2.3.4');
  assert.equal(third.allowed, true);
  assert.equal(third.remaining, 0);

  const blocked = limiter.check('ip:1.2.3.4');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 60);

  // Separate client IP has independent quota
  assert.equal(limiter.check('ip:5.6.7.8').allowed, true);

  // Advance clock past 60s window
  clock += 60_001;
  assert.equal(limiter.check('ip:1.2.3.4').allowed, true);
});
