import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hashAdminPassword, verifyAdminPassword } from "@/lib/admin/password";
import { ADMIN_SESSION_TTL_S, adminPanelConfigured, createAdminSession, verifyAdminSession } from "@/lib/admin/session";

describe("admin panel password", () => {
  it("accepts only the password it was made from", async () => {
    const stored = await hashAdminPassword("correct horse battery");
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(await verifyAdminPassword("correct horse battery", stored)).toBe(true);
    expect(await verifyAdminPassword("correct horse batterY", stored)).toBe(false);
    expect(await verifyAdminPassword("", stored)).toBe(false);
  });

  it("rejects a missing or malformed hash", async () => {
    expect(await verifyAdminPassword("x", undefined)).toBe(false);
    expect(await verifyAdminPassword("x", "sha256$abc")).toBe(false);
  });
});

describe("admin panel session", () => {
  const env = { ...process.env };
  beforeEach(async () => {
    process.env.ADMIN_SESSION_SECRET = "s".repeat(43);
    process.env.ADMIN_PANEL_PASSWORD_HASH = await hashAdminPassword("correct horse battery");
  });
  afterEach(() => {
    process.env = { ...env };
  });

  it("verifies its own tokens until they expire", async () => {
    const now = Date.now();
    const token = await createAdminSession(now);
    expect(await verifyAdminSession(token!, now)).toBe(true);
    expect(await verifyAdminSession(token!, now + (ADMIN_SESSION_TTL_S + 1) * 1000)).toBe(false);
  });

  it("rejects tampered tokens", async () => {
    const token = (await createAdminSession())!;
    const [v, exp, nonce, sig] = token.split(".");
    expect(await verifyAdminSession(`${v}.${Number(exp) + 3600}.${nonce}.${sig}`)).toBe(false);
    expect(await verifyAdminSession(`${v}.${exp}.${nonce}.${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`)).toBe(false);
    expect(await verifyAdminSession(undefined)).toBe(false);
  });

  it("signs everyone out when the password changes", async () => {
    const token = (await createAdminSession())!;
    process.env.ADMIN_PANEL_PASSWORD_HASH = await hashAdminPassword("another long password");
    expect(await verifyAdminSession(token)).toBe(false);
  });

  it("fails closed without env", async () => {
    delete process.env.ADMIN_SESSION_SECRET;
    expect(adminPanelConfigured()).toBe(false);
    expect(await createAdminSession()).toBeNull();
  });
});
