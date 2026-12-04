import "server-only";

/**
 * A per-IP limit for the AI routes (/api/chat, /api/vendor-chat, /api/onboarding): they spend paid
 * model tokens and need no account (guests and onboarding use them), so a visitor may not turn them
 * into a free proxy. In-memory, per server instance: a cheap brake, not an exact quota.
 */
type Window = { start: number; count: number };
const buckets = new Map<string, Window>();

export function clientIp(req: Request): string {
  return req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** true → allowed; counts the request in every window given (e.g. per minute and per day) */
export function allow(scope: string, req: Request, limits: { perMinute: number; perDay: number }, now = Date.now()): boolean {
  const ip = clientIp(req);
  const windows: [string, number, number][] = [
    [`${scope}:m:${ip}`, 60_000, limits.perMinute],
    [`${scope}:d:${ip}`, 86_400_000, limits.perDay],
  ];
  for (const [key, span, max] of windows) {
    const w = buckets.get(key);
    if (w && now - w.start < span && w.count >= max) return false;
  }
  for (const [key, span] of windows) {
    const w = buckets.get(key);
    if (!w || now - w.start >= span) buckets.set(key, { start: now, count: 1 });
    else w.count++;
  }
  if (buckets.size > 50_000) {
    for (const [key, w] of buckets) if (now - w.start >= 86_400_000) buckets.delete(key);
  }
  return true;
}

export const tooMany = () => Response.json({ error: "Too many requests" }, { status: 429, headers: { "retry-after": "60" } });
