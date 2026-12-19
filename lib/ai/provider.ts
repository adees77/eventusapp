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
 * assistant (one message from the vendor card), "extract" — onboarding text → JSON, "talk" — the
 * onboarding chat's next words together with the facts from the message (JSON).
 */
export type AiTask = "chat" | "reply" | "extract" | "talk";

/**
 * GPT-5 are reasoning models: no custom temperature, the limit is `max_completion_tokens` and it
 * also counts the hidden reasoning, so it is far above the length of the visible answer.
 * `reasoning_effort` buys accuracy at the price of latency; `verbosity` keeps answers short.
 */
const OPENAI_TASKS = {
  chat: { model: () => process.env.OPENAI_MODEL || "gpt-5", reasoning_effort: "low", verbosity: "low", max_completion_tokens: 6000 },
  reply: { model: () => process.env.OPENAI_MODEL || "gpt-5", reasoning_effort: "low", verbosity: "low", max_completion_tokens: 4000 },
  extract: { model: () => process.env.OPENAI_MINI_MODEL || "gpt-5-mini", reasoning_effort: "minimal", verbosity: "low", max_completion_tokens: 1000 },
  talk: { model: () => process.env.OPENAI_MINI_MODEL || "gpt-5-mini", reasoning_effort: "low", verbosity: "low", max_completion_tokens: 3000 },
} as const;

const DEEPSEEK_TASKS = {
  chat: { temperature: 0.4, max_tokens: 2000 },
  reply: { temperature: 0.5, max_tokens: 600 },
  extract: { temperature: 0, max_tokens: 300 },
  talk: { temperature: 0.6, max_tokens: 600 },
} as const;

/**
 * Model ids that answered «not found» (retired, renamed, or not enabled for this key) are swapped for
 * the best chat model the key can actually use, picked once from GET /models and kept for the instance.
 */
const replacement = new Map<string, string | null>();

/** The newest general GPT chat model in the list: gpt-N[.M] first, then its -mini; never audio/realtime/search variants */
export function pickChatModel(ids: string[], mini: boolean): string | null {
  const rank = (id: string) => {
    const m = /^gpt-(\d+)(?:\.(\d+))?o?(-mini)?$/.exec(id);
    if (!m) return -1;
    const v = Number(m[1]) * 100 + Number(m[2] ?? 0);
    return v * 2 + (!!m[3] === mini ? 1 : 0);
  };
  const best = ids.map((id) => [id, rank(id)] as const).filter(([, r]) => r >= 0).sort((a, b) => b[1] - a[1])[0];
  return best?.[0] ?? null;
}

async function availableModel(base: string, key: string, wanted: string, mini: boolean): Promise<string | null> {
  if (replacement.has(wanted)) return replacement.get(wanted) ?? null;
  let pick: string | null = null;
  try {
    const res = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const ids = ((await res.json()) as { data?: { id: string }[] }).data?.map((m) => m.id) ?? [];
      pick = pickChatModel(ids, mini);
    } else console.error("[ai] GET /models", res.status, (await res.text()).slice(0, 300));
  } catch (err) {
    console.error("[ai] GET /models", err);
  }
  if (pick === wanted) pick = null;
  console.error(`[ai] model «${wanted}» is not available for this key; using ${pick ?? "nothing (no chat model found)"}`);
  replacement.set(wanted, pick);
  return pick;
}

/** POST /chat/completions of an OpenAI-compatible provider with this task's model settings */
export async function chatCompletions(
  mode: "openai" | "deepseek",
  task: AiTask,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Response> {
  const openai = mode === "openai";
  const base = (openai ? process.env.OPENAI_BASE_URL || "https://api.openai.com/v1" : process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, "");
  const key = (openai ? process.env.OPENAI_API_KEY : process.env.DEEPSEEK_API_KEY) ?? "";
  let settings: Record<string, unknown>;
  if (openai) {
    const { model, ...rest } = OPENAI_TASKS[task];
    settings = { model: model(), ...rest };
  } else {
    settings = { model: process.env.DEEPSEEK_MODEL || "deepseek-chat", ...DEEPSEEK_TASKS[task] };
  }
  const wanted = String(settings.model);
  const post = (model: string, extra: Record<string, unknown> = {}) =>
    fetch(`${base}/chat/completions`, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ ...settings, ...extra, ...body, model }),
    });

  const known = replacement.get(wanted);
  let res = await post(known ?? wanted, known && !/^gpt-5/.test(known) ? legacyParams(settings) : {});
  if (res.status === 404) {
    console.error("[ai]", mode, wanted, "404", (await res.clone().text()).slice(0, 300));
    const alt = await availableModel(base, key, wanted, task === "extract" || task === "talk");
    if (alt) res = await post(alt, /^gpt-5/.test(alt) ? {} : legacyParams(settings));
  }
  if (res.ok) {
    lastFailure = null;
    return res;
  }
  await noteFailure(mode, res);
  // the key is wrong, out of money or the service is down: the other OpenAI-compatible provider takes over
  if (openai && process.env.DEEPSEEK_API_KEY && process.env.AI_PROVIDER !== "openai" && (res.status === 401 || res.status === 403 || res.status === 429 || res.status >= 500)) {
    console.error("[ai] openai failed, trying deepseek");
    return chatCompletions("deepseek", task, body, signal);
  }
  return res;
}

/** The last provider failure, as «openai 429 insufficient_quota»: no secrets, only what went wrong */
let lastFailure: string | null = null;
export const aiFailure = () => lastFailure;

async function noteFailure(mode: string, res: Response) {
  let code = "";
  try {
    const e = ((await res.clone().json()) as { error?: { code?: string; type?: string } }).error;
    code = e?.code || e?.type || "";
  } catch {
    /* not JSON */
  }
  lastFailure = `${mode} ${res.status}${code ? ` ${String(code).slice(0, 40)}` : ""}`;
  console.error("[ai]", lastFailure, (await res.clone().text().catch(() => "")).slice(0, 300));
}

/** Older chat models know neither reasoning_effort nor verbosity, and take max_tokens */
function legacyParams(settings: Record<string, unknown>): Record<string, unknown> {
  return { reasoning_effort: undefined, verbosity: undefined, max_completion_tokens: undefined, max_tokens: Math.min(Number(settings.max_completion_tokens ?? 2000), 2000) };
}
