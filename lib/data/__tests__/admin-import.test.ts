import { beforeEach, describe, expect, it } from "vitest";
import { asActor, importServerUsers } from "../actions";
import type { Actor } from "../policies";
import { buildLiveSeed } from "../seed";
import { getDB, useDataStore } from "../store";

const admin: Actor = { id: "u-admin-panel", role: "admin" };

describe("importServerUsers", () => {
  beforeEach(() => useDataStore.setState({ db: buildLiveSeed(), hydrated: true }));

  it("adds real sign-ups and refreshes known ones", async () => {
    await asActor(admin, () => importServerUsers([{ id: "a", role: "client", name: "A", email: "a@x.kg" }]));
    await asActor(admin, () => importServerUsers([{ id: "a", role: "client", name: "A2" }, { id: "b", role: "client", name: "B" }]));
    const users = getDB().users.filter((u) => u.id === "a" || u.id === "b");
    expect(users).toHaveLength(2);
    expect(users.find((u) => u.id === "a")).toMatchObject({ name: "A2", email: "a@x.kg" });
  });

  it("is admin only", async () => {
    await expect(asActor({ id: "c", role: "client" }, () => importServerUsers([]))).rejects.toThrow();
  });
});
