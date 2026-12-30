import { beforeEach, describe, expect, it, vi } from "vitest";
import webPush from "web-push";
import { POST } from "@/app/api/push/deliver/route";
import { adminRpc } from "@/lib/admin/db";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin/db", () => ({ adminRpc: vi.fn() }));
vi.mock("@/lib/server/rate-limit", () => ({ allow: () => true }));
vi.mock("web-push", async (importOriginal) => {
  const actual = await importOriginal<{ default: typeof import("web-push") }>();
  return { default: { ...actual.default, sendNotification: vi.fn() } };
});

const endpoint = "https://web.push.apple.com/test-endpoint";
const request = () => new Request("https://www.eventusai.app/api/push/deliver", {
  method: "POST",
  body: JSON.stringify({ ticket: "eeaa7ec1-be86-484c-8fed-a4f969286f07" }),
});

describe("Web Push delivery diagnostics", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(adminRpc).mockImplementation(async (method) => ({
      ok: true,
      data: method === "eventus_push_claim" ? {
        kind: "question", href: "/vendor/assistant", userId: "test-owner",
        subscriptions: [{ endpoint, keys: { p256dh: "test-p256dh", auth: "test-auth" }, locale: "uz" }],
      } : { publicKey: "test-public", privateKey: "test-private" },
    }) as never);
  });

  it("reports provider acceptance without exposing subscription data", async () => {
    vi.mocked(webPush.sendNotification).mockResolvedValueOnce({ statusCode: 201, headers: {}, body: "" });
    const result = await POST(request());
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ accepted: 1, failures: [] });
    const [, payload] = vi.mocked(webPush.sendNotification).mock.calls[0];
    expect(JSON.parse(String(payload))).toMatchObject({ body: "Xo‘jayin, yordamingiz kerak" });
  });

  it("uses custom copy for a targeted Eventus notification", async () => {
    vi.mocked(adminRpc).mockResolvedValueOnce({ ok: true, data: {
      kind: "broadcast", href: "/support/chat?reply=test", userId: "test-owner", body: "Test message ;)",
      subscriptions: [{ endpoint, keys: { p256dh: "test-p256dh", auth: "test-auth" }, locale: "uz" }],
    } } as never);
    vi.mocked(webPush.sendNotification).mockResolvedValueOnce({ statusCode: 201, headers: {}, body: "" });
    await POST(request());
    const [, payload] = vi.mocked(webPush.sendNotification).mock.calls[0];
    expect(JSON.parse(String(payload))).toMatchObject({ body: "Test message ;)" });
  });

  it("records the provider rejection instead of reporting success", async () => {
    vi.mocked(webPush.sendNotification).mockRejectedValueOnce(new webPush.WebPushError("Rejected", 403, {}, "provider detail", endpoint));
    const result = await POST(request());
    expect(result.status).toBe(502);
    expect(await result.json()).toEqual({ accepted: 0, failures: [403] });
  });

  it("removes an expired subscription and retains the provider status", async () => {
    vi.mocked(webPush.sendNotification).mockRejectedValueOnce(new webPush.WebPushError("Expired", 410, {}, "", endpoint));
    const result = await POST(request());
    expect(result.status).toBe(502);
    expect(await result.json()).toEqual({ accepted: 0, failures: [410] });
    expect(adminRpc).toHaveBeenCalledWith("eventus_push_remove_expired", expect.objectContaining({ p_endpoint: endpoint }));
  });
});
