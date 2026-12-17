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
