import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { pickChatModel } = await import("@/lib/ai/provider");

describe("pickChatModel", () => {
  const ids = ["gpt-4o", "gpt-4o-mini", "gpt-4.1", "gpt-5", "gpt-5-mini", "gpt-5.1", "gpt-5.1-mini", "gpt-5-2025-08-07", "gpt-4o-realtime-preview", "o3", "dall-e-3"];
  it("takes the newest plain chat model, or its mini for small tasks", () => {
    expect(pickChatModel(ids, false)).toBe("gpt-5.1");
    expect(pickChatModel(ids, true)).toBe("gpt-5.1-mini");
  });
  it("falls back to older generations and ignores non-chat ids", () => {
    expect(pickChatModel(["gpt-4o", "gpt-4.1", "whisper-1"], false)).toBe("gpt-4.1");
    expect(pickChatModel(["o3", "tts-1"], false)).toBeNull();
  });
});

describe("rankChatModels", () => {
  it("lists every usable model, the best first", async () => {
    const { rankChatModels } = await import("@/lib/ai/provider");
    expect(rankChatModels(["gpt-4o-mini", "gpt-5", "o3", "gpt-4.1", "gpt-5-mini"], true)).toEqual(["gpt-5-mini", "gpt-5", "gpt-4.1", "gpt-4o-mini"]);
  });
});

describe("chatCompletions with a model the key cannot use", () => {
  it("tries the next models until one answers, and keeps it", async () => {
    process.env.OPENAI_API_KEY = "test";
    const calls: string[] = [];
    const fetchMock = vi.fn(async (url: string, init?: { body?: string }) => {
      if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "gpt-5-mini" }, { id: "gpt-4o-mini" }] }));
      const model = JSON.parse(init?.body ?? "{}").model as string;
      calls.push(model);
      return model === "gpt-4o-mini" ? new Response("{}", { status: 200 }) : new Response(JSON.stringify({ error: { code: "model_not_found" } }), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const { chatCompletions } = await import("@/lib/ai/provider");
    const res = await chatCompletions("openai", "extract", { messages: [] });
    expect(res.ok).toBe(true);
    expect(calls).toEqual(["gpt-5-mini", "gpt-4o-mini"]);
    calls.length = 0;
    await chatCompletions("openai", "extract", { messages: [] });
    expect(calls).toEqual(["gpt-4o-mini"]);
    vi.unstubAllGlobals();
    delete process.env.OPENAI_API_KEY;
  });
});
