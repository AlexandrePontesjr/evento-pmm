export interface RateLimitCheck {
  limited: boolean;
  retryAfterSec: number;
  remaining: number;
}

export interface FixedWindowRateLimiterOptions {
  maxRequests: number;
  windowMs: number;
  maxEntries?: number;
}

export interface FixedWindowRateLimiter {
  consume(key: string, now?: number): RateLimitCheck;
  reset(key?: string): void;
  size(): number;
  dispose(): void;
}

interface WindowEntry {
  count: number;
  resetAt: number;
}

function pruneExpiredEntries(entries: Map<string, WindowEntry>, now: number): void {
  for (const [key, entry] of Array.from(entries.entries())) {
    if (now > entry.resetAt) {
      entries.delete(key);
    }
  }
}

function consumeWindowEntry(
  entries: Map<string, WindowEntry>,
  key: string,
  now: number,
  opts: { maxRequests: number; windowMs: number; maxEntries: number }
): RateLimitCheck {
  if (entries.size >= opts.maxEntries) {
    pruneExpiredEntries(entries, now);
  }
  if (entries.size >= opts.maxEntries && !entries.has(key)) {
    const oldestKey = entries.keys().next().value;
    if (oldestKey !== undefined) entries.delete(oldestKey);
  }

  const existing = entries.get(key);
  if (!existing || now > existing.resetAt) {
    entries.set(key, { count: 1, resetAt: now + opts.windowMs });
    return { limited: false, retryAfterSec: 0, remaining: Math.max(0, opts.maxRequests - 1) };
  }

  existing.count += 1;
  if (existing.count > opts.maxRequests) {
    return {
      limited: true,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      remaining: 0,
    };
  }

  return {
    limited: false,
    retryAfterSec: 0,
    remaining: Math.max(0, opts.maxRequests - existing.count),
  };
}

/**
 * Creates a bounded in-memory fixed-window rate limiter with automatic expiration cleanup.
 */
export function createFixedWindowRateLimiter(
  options: FixedWindowRateLimiterOptions
): FixedWindowRateLimiter {
  const maxRequests = Math.max(1, options.maxRequests);
  const windowMs = Math.max(1000, options.windowMs);
  const maxEntries = Math.max(100, options.maxEntries ?? 5000);
  const entries = new Map<string, WindowEntry>();
  const sweepTimer = setInterval(() => pruneExpiredEntries(entries, Date.now()), windowMs);
  sweepTimer.unref?.();

  return {
    consume: (key, now = Date.now()) =>
      consumeWindowEntry(entries, key, now, { maxRequests, windowMs, maxEntries }),
    reset: (key) => (key !== undefined ? void entries.delete(key) : entries.clear()),
    size: () => entries.size,
    dispose: () => {
      clearInterval(sweepTimer);
      entries.clear();
    },
  };
}
