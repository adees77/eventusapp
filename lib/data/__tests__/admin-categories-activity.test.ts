import { beforeEach, describe, expect, it } from "vitest";
import { addCategory, asActor, removeCategory } from "../actions";
import { PolicyError } from "../policies";
import { buildSeed } from "../seed";
import { useDataStore } from "../store";
import { selectAdminUsers, selectRecentUserActivity } from "../views/admin";

const ADMIN = { id: "panel-admin", role: "admin" as const };
const CLIENT = { id: "u-client-1", role: "client" as const };

describe("admin categories & user activity", () => {
  beforeEach(() => {
    useDataStore.setState({ db: buildSeed(), hydrated: true });
  });

  it("lets an admin add a new category and remove an unused one", async () => {
    const initialCount = useDataStore.getState().db.categories.length;

    await asActor(ADMIN, () => addCategory({ name: { ru: "Кейтеринг", en: "Catering" }, icon: "utensils" }));
    const afterAdd = useDataStore.getState().db.categories;
    expect(afterAdd.length).toBe(initialCount + 1);
    const added = afterAdd.find((c) => c.id === "catering");
    expect(added).toBeDefined();
    expect(added?.name).toEqual({ ru: "Кейтеринг", en: "Catering" });
    expect(added?.icon).toBe("utensils");

    await asActor(ADMIN, () => removeCategory("catering"));
    expect(useDataStore.getState().db.categories.length).toBe(initialCount);
  });

  it("refuses to remove a category that still has vendors", async () => {
    const usedCategory = useDataStore.getState().db.vendors[0].category;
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
    const db = useDataStore.getState().db;
    const { rows } = selectAdminUsers(db, "", "all", "recent");
    expect(rows[0].lastActiveAt).toBe(ts);

    const feed = selectRecentUserActivity(db, 5);
    expect(feed.length).toBeGreaterThan(0);
    expect(feed[0].at >= feed[feed.length - 1].at).toBe(true);
  });
});
