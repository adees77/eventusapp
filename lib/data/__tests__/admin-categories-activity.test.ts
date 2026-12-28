import { beforeEach, describe, expect, it } from "vitest";
import { addCategory, asActor, removeCategory } from "../actions";
import { PolicyError } from "../policies";
import { buildSeed } from "../seed";
import { getDB, useDataStore } from "../store";
import type { DB } from "../types";
import { selectAdminUsers, selectRecentUserActivity } from "../views/admin";

const ADMIN = { id: "panel-admin", role: "admin" as const };
const CLIENT = { id: "u-client-1", role: "client" as const };

describe("admin categories & user activity", () => {
  beforeEach(() => {
    useDataStore.setState({ db: buildSeed(), hydrated: true });
  });

  it("lets an admin add a new category and remove an unused one", async () => {
    const initialCount = getDB().categories.length;

    await asActor(ADMIN, () => addCategory({ name: { ru: "Кейтеринг", en: "Catering" }, icon: "utensils" }));
    const afterAdd = getDB().categories;
    expect(afterAdd.length).toBe(initialCount + 1);
    const added = afterAdd.find((c) => c.id === "catering");
    expect(added).toBeDefined();
    expect(added?.name).toEqual({ ru: "Кейтеринг", en: "Catering" });
    expect(added?.icon).toBe("utensils");

    await asActor(ADMIN, () => removeCategory("catering"));
    expect(getDB().categories.length).toBe(initialCount);
  });

  it("refuses to remove a category that still has vendors", async () => {
    const usedCategory = getDB().vendors[0].category;
    await expect(asActor(ADMIN, () => removeCategory(usedCategory))).rejects.toThrow(/vendors/i);
  });

  it("blocks non-admins from adding or removing categories", async () => {
    await expect(asActor(CLIENT, () => addCategory({ name: { ru: "Тест", en: "Test" } }))).rejects.toThrow(PolicyError);
    await expect(asActor(CLIENT, () => removeCategory("cars"))).rejects.toThrow(PolicyError);
  });

  it("sorts users by recent activity and builds recent activity feed", () => {
    const ts = "2099-01-01T00:00:00.000Z";
    useDataStore.getState().update((d) => ({
      ...d,
      users: d.users.map((u, i) => (i === 0 ? { ...u, lastActiveAt: ts } : u)),
    }));
    const db = getDB();
    const { rows } = selectAdminUsers(db, "", "all", "recent");
    expect(rows[0].lastActiveAt).toBe(ts);

    const feed = selectRecentUserActivity(db, 5);
    expect(feed.length).toBeGreaterThan(0);
    expect(feed[0].at >= feed[feed.length - 1].at).toBe(true);
  });

  it("combines role and push filters without treating unknown status as disabled", () => {
    const db: DB = {
      ...getDB(),
      users: [
        { id: "v-on", name: "Vendor on", role: "vendor", pushSubscribed: true },
        { id: "v-off", name: "Vendor off", role: "vendor", pushSubscribed: false },
        { id: "v-unknown", name: "Vendor unknown", role: "vendor" },
        { id: "c-on", name: "Client on", role: "client", pushSubscribed: true },
        { id: "c-off", name: "Client off", role: "client", pushSubscribed: false },
      ],
    };
    expect(selectAdminUsers(db, "", "vendor", "recent", "enabled").rows.map((r) => r.user.id)).toEqual(["v-on"]);
    expect(selectAdminUsers(db, "", "vendor", "recent", "disabled").rows.map((r) => r.user.id)).toEqual(["v-off"]);
    expect(selectAdminUsers(db, "", "client", "recent", "disabled").rows.map((r) => r.user.id)).toEqual(["c-off"]);
  });

  it("joins a vendor profile to its account even while they use the client cabinet", () => {
    const seed = getDB();
    const vendor = seed.vendors.find((v) => seed.users.some((u) => u.id === v.ownerId))!;
    const db: DB = {
      ...seed,
      users: seed.users.map((u) => u.id === vendor.ownerId ? { ...u, role: "client", pushSubscribed: true } : u),
    };
    const { rows } = selectAdminUsers(db, vendor.slug, "vendor", "recent", "enabled");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ accountRole: "vendor", user: { id: vendor.ownerId, pushSubscribed: true }, vendor: { id: vendor.id } });
    expect(selectAdminUsers(db, vendor.slug, "client").rows).toHaveLength(0);
  });
});
