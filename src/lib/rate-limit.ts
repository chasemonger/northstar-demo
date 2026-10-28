// Simple per-IP rate limit, kept in server memory.
//   - Over the soft limit: replies switch to the scripted responder (free), not an error.
//   - Over the hard limit: the request is rejected with 429 (likely abuse).
// Tradeoff: on Vercel each server instance has its own memory, so this is per instance.
// A real deployment would use a shared store such as Redis. See README "Known tradeoffs".

const WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const SOFT_LIMIT = 20; // messages per window that may use Claude
const HARD_LIMIT = 60; // messages per window before we refuse entirely

const requestTimes = new Map<string, number[]>();

export type RateLimitResult = "ok" | "soft_limited" | "hard_limited";

export function checkRateLimit(ip: string): RateLimitResult {
  const now = Date.now();
  const recent = (requestTimes.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  requestTimes.set(ip, recent);

  // Keep memory bounded: drop IPs with no recent requests.
  if (requestTimes.size > 5000) {
    for (const [key, times] of requestTimes) {
      if (times.every((t) => now - t >= WINDOW_MS)) requestTimes.delete(key);
    }
  }

  if (recent.length > HARD_LIMIT) return "hard_limited";
  if (recent.length > SOFT_LIMIT) return "soft_limited";
  return "ok";
}

// Vercel puts the caller's IP first in x-forwarded-for.
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
}
