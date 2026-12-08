import "server-only";

/**
 * Which model answers, and how to call it. One place for all three AI routes.
 * Order: OpenAI → DeepSeek → Claude → scripted demo; AI_PROVIDER forces one.
 * Keys are server-only env vars and never reach the browser.
 */
export type AiMode = "openai" | "deepseek" | "claude" | "mock";

export function aiMode(): AiMode {
  const forced = process.env.AI_PROVIDER;
  if (forced === "mock") return "mock";
  if ((forced === "openai" || !forced) && process.env.OPENAI_API_KEY) return "openai";
  if ((forced === "deepseek" || !forced) && process.env.DEEPSEEK_API_KEY) return "deepseek";
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  return "mock";
}

/**
 * What the call is for. "chat" — the client's assistant (tools, streaming), "reply" — the vendor's
 * assistant (one message from the vendor card), "extract" — onboarding text → JSON.
 */
export type AiTask = "chat" | "reply" | "extract";

/**
 * GPT-5 are reasoning models: no custom temperature, the limit is `max_completion_tokens` and it
 * also counts the hidden reasoning, so it is far above the length of the visible answer.
 * `reasoning_effort` buys accuracy at the price of latency; `verbosity` keeps answers short.
 */
const OPENAI_TASKS = {
  chat: { model: () => process.env.OPENAI_MODEL || "gpt-5", reasoning_effort: "low", verbosity: "low", max_completion_tokens: 6000 },
  reply: { model: () => process.env.OPENAI_MODEL || "gpt-5", reasoning_effort: "low", verbosity: "low", max_completion_tokens: 4000 },
  extract: { model: () => process.env.OPENAI_MINI_MODEL || "gpt-5-mini", reasoning_effort: "minimal", verbosity: "low", max_completion_tokens: 1000 },
} as const;

const DEEPSEEK_TASKS = {
  chat: { temperature: 0.4, max_tokens: 2000 },
  reply: { temperature: 0.5, max_tokens: 600 },
  extract: { temperature: 0, max_tokens: 300 },
} as const;

/** POST /chat/completions of an OpenAI-compatible provider with this task's model settings */
export function chatCompletions(
  mode: "openai" | "deepseek",
  task: AiTask,
  body: Record<string, unknown>,
  signal?: AbortSignal,
) {
  const openai = mode === "openai";
  const base = openai
    ? process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"
    : process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com";
  let settings: Record<string, unknown>;
  if (openai) {
    const { model, ...rest } = OPENAI_TASKS[task];
    settings = { model: model(), ...rest };
  } else {
    settings = { model: process.env.DEEPSEEK_MODEL || "deepseek-chat", ...DEEPSEEK_TASKS[task] };
  }
  return fetch(`${base}/chat/completions`, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openai ? process.env.OPENAI_API_KEY : process.env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({ ...settings, ...body }),
  });
}
