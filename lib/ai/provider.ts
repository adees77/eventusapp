import "server-only";

/**
 * Which model answers, and how to call it. One place for all three AI routes.
 * Order: OpenAI → DeepSeek → Claude → scripted demo; AI_PROVIDER forces one.
 * Keys are server-only env vars and never reach the browser.
 */
export type AiMode = "openai" | "deepseek" | "claude" | "mock";

export function aiProviders(): Exclude<AiMode, "mock">[] {
  const candidates = [
    ["openai", process.env.OPENAI_API_KEY],
    ["deepseek", process.env.DEEPSEEK_API_KEY],
    ["claude", process.env.ANTHROPIC_API_KEY],
  ] as const;
  const forced = process.env.AI_PROVIDER;
  return candidates.filter(([mode, key]) => key && (!forced || forced === mode)).map(([mode]) => mode);
}

export function aiMode(): AiMode {
  return aiProviders()[0] ?? "mock";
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
  extract: { model: () => process.env.OPENAI_MINI_MODEL || "gpt-5-mini", reasoning_effort: "low", verbosity: "low", max_completion_tokens: 1000 },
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
const exhausted = new Map<string, number>();

/** General GPT chat models in the list, the best first: newest gpt-N[.M], its -mini first for small tasks; never audio/realtime/search variants */
export function rankChatModels(ids: string[], mini: boolean): string[] {
  const rank = (id: string) => {
    const m = /^gpt-(\d+)(?:\.(\d+))?o?(-mini)?$/.exec(id);
    if (!m) return -1;
    const v = Number(m[1]) * 100 + Number(m[2] ?? 0);
    return v * 2 + (!!m[3] === mini ? 1 : 0);
  };
  return ids
    .map((id) => [id, rank(id)] as const)
    .filter(([, r]) => r >= 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

/** The newest general GPT chat model in the list */
export const pickChatModel = (ids: string[], mini: boolean): string | null => rankChatModels(ids, mini)[0] ?? null;

/** Widely available models, tried last when the account's list gives nothing that works */
const SAFE_MODELS = {
  mini: ["gpt-5-mini", "gpt-5", "gpt-4.1-mini", "gpt-4o-mini", "gpt-4.1", "gpt-4o"],
  full: ["gpt-5", "gpt-5-mini", "gpt-4.1", "gpt-4o", "gpt-4.1-mini", "gpt-4o-mini"],
};

/**
 * Models to try instead of one that answered «not found», the best first. A model can be in the
 * account's list and still refuse (organisation not verified, a project limited to some models), so
 * there are several to try, not one.
 */
async function alternatives(base: string, key: string, wanted: string, mini: boolean, signal?: AbortSignal): Promise<string[]> {
  let listed: string[] = [];
  try {
    const timeout = AbortSignal.timeout(5000);
    const res = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` }, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if (res.ok) listed = ((await res.json()) as { data?: { id: string }[] }).data?.map((m) => m.id) ?? [];
    else console.warn("[ai] GET /models", res.status);
  } catch (err) {
    console.error("[ai] GET /models", err);
  }
  const ranked = rankChatModels(listed, mini);
  // the newest listed ones, then the usual models (a project often allows only a few), then the rest of the list
  return [...new Set([...ranked.slice(0, 2), ...SAFE_MODELS[mini ? "mini" : "full"], ...ranked.slice(2)])].filter((id) => id !== wanted).slice(0, 10);
}

/** POST /chat/completions of an OpenAI-compatible provider with this task's model settings */
export async function chatCompletions(
  mode: "openai" | "deepseek",
  task: AiTask,
  body: Record<string, unknown>,
  signal?: AbortSignal,
  allowProviderFallback = true,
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

  const requestModel = async (model: string) => {
    const legacy = openai && /^gpt-(?:3|4)(?:[.o-]|$)/.test(model);
    const res = await post(model, legacy ? legacyParams(settings) : {});
    if (!openai || res.status !== 400) return res;
    const rejection = (await res.clone().json().catch(() => null)) as { error?: { param?: string; code?: string } } | null;
    const param = rejection?.error?.param;
    if (param === "verbosity" || param === "reasoning_effort") {
      return post(model, { reasoning_effort: undefined, verbosity: undefined });
    }
    if (param === "max_completion_tokens" && rejection?.error?.code === "unsupported_parameter") return post(model, legacyParams(settings));
    return res;
  };

  const known = replacement.get(wanted);
  let res = await requestModel(known ?? wanted);
  // what the provider said about the model we asked for (the alternatives below may fail differently)
  const first = res.ok ? null : await describe(mode, res, known ?? wanted);
  if (openai && (res.status === 404 || (res.status === 403 && first?.includes("model_not_found"))) && (exhausted.get(wanted) ?? 0) < Date.now()) {
    console.warn("[ai]", first);
    replacement.delete(wanted);
    // nothing worked: don't run the whole list again on every request for a while
    exhausted.set(wanted, Date.now() + 10 * 60_000);
    // try the next best models until one answers; the one that does is kept for this instance
    for (const alt of await alternatives(base, key, wanted, task === "extract" || task === "talk", signal)) {
      if (alt === known) continue;
      res = await requestModel(alt);
      if (res.status === 404 || (res.status === 403 && (await describe(mode, res, alt)).includes("model_not_found"))) continue;
      if (res.ok) {
        console.error(`[ai] model «${wanted}» is not available for this key; using ${alt}`);
        replacement.set(wanted, alt);
        exhausted.delete(wanted);
      }
      break;
    }
  }
  if (res.ok) {
    lastFailure = null;
    return res;
  }
  const last = await describe(mode, res, "");
  lastFailure = first && !first.startsWith(last.split(":")[0]) ? `${first} | other models: ${last}` : (first ?? last);
  console.error("[ai]", lastFailure);
  // the key is wrong, out of money, has no model it may use, or the service is down: the other OpenAI-compatible provider takes over
  if (allowProviderFallback && openai && process.env.DEEPSEEK_API_KEY && process.env.AI_PROVIDER !== "openai" && ([401, 402, 403, 404, 429].includes(res.status) || res.status >= 500)) {
    console.error("[ai] openai failed, trying deepseek");
    const openaiReason = lastFailure;
    const other = await chatCompletions("deepseek", task, body, signal);
    // both failed: keep why OpenAI refused too, not only DeepSeek's answer
    if (!other.ok) lastFailure = `${openaiReason} || ${lastFailure}`;
    return other;
  }
  return res;
}

/** The last provider failure, as «openai 429 insufficient_quota»: no secrets, only what went wrong */
let lastFailure: string | null = null;
export const aiFailure = () => lastFailure;

/** «openai 404 model_not_found (gpt-5-mini): The model … does not exist or you do not have access to it» — no keys, no ids */
async function describe(mode: string, res: Response, model: string): Promise<string> {
  let code = "";
  let message = "";
  try {
    const e = ((await res.clone().json()) as { error?: { code?: string; type?: string; message?: string } }).error;
    code = String(e?.code || e?.type || "").slice(0, 40);
    message = String(e?.message ?? "")
      .replace(/\b(org|proj|sk|user)-[\w-]+/g, "$1-…")
      .slice(0, 220);
  } catch {
    /* not JSON */
  }
  return `${mode} ${res.status}${code ? ` ${code}` : ""}${model ? ` (${model.slice(0, 40)})` : ""}${message ? `: ${message}` : ""}`;
}

/** Older chat models know neither reasoning_effort nor verbosity, and take max_tokens */
function legacyParams(settings: Record<string, unknown>): Record<string, unknown> {
  return { reasoning_effort: undefined, verbosity: undefined, max_completion_tokens: undefined, max_tokens: Math.min(Number(settings.max_completion_tokens ?? 2000), 2000) };
}
