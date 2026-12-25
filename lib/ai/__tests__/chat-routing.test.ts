import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/rate-limit", () => ({ allow: () => true, tooMany: () => new Response("", { status: 429 }) }));
vi.mock("../openai-agent", () => ({
  async *streamOpenAITurn() { yield { type: "error", message: "api_402" }; },
}));
vi.mock("../claude-agent", () => ({
  async *streamClaudeTurn() {
    yield { type: "text", text: "Саламатсызбы!" };
    yield { type: "done", content: [{ type: "text", text: "Саламатсызбы!" }], stop_reason: "end_turn" };
  },
}));

import { POST } from "@/app/api/chat/route";
import { aiProviders, chatCompletions } from "../provider";

function request() {
  return new Request("https://example.test/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Саламатсызбы!" }], context: { locale: "ru", today: "2026-12-24" } }),
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("chat provider routing", () => {
  it("reports the provider that actually answered after an earlier provider failed", async () => {
    vi.stubEnv("AI_PROVIDER", "");
    vi.stubEnv("OPENAI_API_KEY", "test");
    vi.stubEnv("DEEPSEEK_API_KEY", "test");
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    expect(aiProviders()).toEqual(["openai", "deepseek", "claude"]);
    const text = await (await POST(request())).text();
    expect(text).toContain('"type":"mode","mode":"claude"');
    expect(text).toContain("Саламатсызбы!");
    expect(text).not.toContain('"mode":"mock"');
  });

  it("reports when the script answered and does not expose provider diagnostics", async () => {
    vi.stubEnv("AI_PROVIDER", "deepseek");
    vi.stubEnv("DEEPSEEK_API_KEY", "test");
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    const text = await (await POST(request())).text();
    expect(text).toContain('"type":"mode","mode":"mock"');
    expect(text).toContain("Саламатсызбы!");
    expect(text).not.toContain("api_402");
  });

  it("retries incompatible optional model parameters while retaining the token cap", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test");
    vi.stubEnv("OPENAI_MODEL", "gpt-5-test");
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: { param: "verbosity" } }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ choices: [] }));
    vi.stubGlobal("fetch", fetcher);
    expect((await chatCompletions("openai", "reply", {})).ok).toBe(true);
    const body = JSON.parse(fetcher.mock.calls[1][1].body);
    expect(body.max_completion_tokens).toBeGreaterThan(0);
    expect(body).not.toHaveProperty("verbosity");
    expect(body).not.toHaveProperty("reasoning_effort");
  });
});
