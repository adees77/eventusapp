import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { allow } from "../rate-limit";

const req = (ip: string) => new Request("http://x/api/chat", { method: "POST", headers: { "x-real-ip": ip } });

describe("AI rate limit", () => {
  it("stops an IP after the per-minute limit and lets it in again a minute later", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(allow("t1", req("1.1.1.1"), { perMinute: 3, perDay: 100 }, t)).toBe(true);
    expect(allow("t1", req("1.1.1.1"), { perMinute: 3, perDay: 100 }, t + 1)).toBe(false);
    expect(allow("t1", req("2.2.2.2"), { perMinute: 3, perDay: 100 }, t + 1)).toBe(true);
    expect(allow("t1", req("1.1.1.1"), { perMinute: 3, perDay: 100 }, t + 61_000)).toBe(true);
  });

  it("keeps a daily cap", () => {
    const t = 5_000_000;
    for (let i = 0; i < 4; i++) expect(allow("t2", req("3.3.3.3"), { perMinute: 2, perDay: 4 }, t + i * 61_000)).toBe(true);
    expect(allow("t2", req("3.3.3.3"), { perMinute: 2, perDay: 4 }, t + 10 * 61_000)).toBe(false);
  });
});
