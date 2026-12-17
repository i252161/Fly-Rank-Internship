/**
 * Simple in-memory, per-IP rate limiter (fixed window).
 * Good enough to stop one visitor burning the API budget. On serverless it
 * resets per instance, so it is a speed bump, not a guarantee — see README
 * "Known limitations".
 */
const WINDOW_MS = 60_000;
const LIMIT = 10;
const hits = new Map<string, { count: number; start: number }>();

export function checkRateLimit(key: string, now = Date.now()): boolean {
  const entry = hits.get(key);
  if (!entry || now - entry.start >= WINDOW_MS) {
    hits.set(key, { count: 1, start: now });
    return true;
  }
  entry.count += 1;
  return entry.count <= LIMIT;
}

export function resetRateLimit() {
  hits.clear();
}

export const RATE_LIMIT = LIMIT;
