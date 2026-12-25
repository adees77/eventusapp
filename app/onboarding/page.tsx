"use client";

import { format } from "date-fns";
import { ArrowLeft, CalendarDays, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Logo, LogoMark } from "@/components/brand/logo";
import { CategoryIcon } from "@/components/category-icon";
import { Composer } from "@/components/chat/composer";
import { LogoWatermark } from "@/components/chat/logo-watermark";
import { VoiceHero } from "@/components/chat/voice-hero";
import { MonthCalendar } from "@/components/month-calendar";
import { SummaryCard } from "@/components/onboarding/summary-card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { conversationLanguage } from "@/lib/ai/conversation-language";
import { importOnboardingThread } from "@/lib/ai/onboarding-thread";
import { completeClientOnboarding, signUpVendor } from "@/lib/data/actions";
import { CITIES } from "@/lib/data/seed/catalog";
import { useCategories } from "@/lib/data/views/catalog";
import { useUser } from "@/lib/data/views/users";
import type { CategoryId } from "@/lib/data/types";
import { translate, useI18n, type MessageKey } from "@/lib/i18n";
import { type Draft, type LogEntry, useOnboardingDraft } from "@/lib/onboarding/draft";
import { dateChip } from "@/lib/onboarding/parse";
import {
  type Answers,
  type OnbRole,
  STEPS,
  type StepId,
  choiceAnswer,
  clearStep,
  currentStep,
  filledSteps,
  looksLikeVendor,
  mergeAnswers,
  parseAnswer,
  parseStory,
  progress,
  sanitizeAiFields,
  skipAnswer,
  stepsFor,
} from "@/lib/onboarding/script";
import { smallTalk } from "@/lib/onboarding/parse";
import { useActor, useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { eventTitle } from "@/components/onboarding/labels";
import { routes } from "@/lib/routes";

type Bubble = { from: "bot"; lines: string[]; key: string } | { from: "user"; text: string; key: string };

const TYPING_MS = 650;
const RETRY_KEYS: Partial<Record<StepId, MessageKey>> = {
  name: "onboarding.retry.name",
  date: "onboarding.retry.date",
  city: "onboarding.retry.city",
  guests: "onboarding.retry.guests",
  budget: "onboarding.retry.budget",
  phone: "onboarding.retry.phone",
  tagline: "onboarding.retry.tagline",
  offerTitle: "onboarding.retry.offerTitle",
  offerPrice: "onboarding.retry.offerPrice",
};

export default function OnboardingPage() {
  const { t, tn, l, date, money, locale, list } = useI18n();
  const router = useRouter();
  const actor = useActor();
  const user = useUser(actor.id);
  const categories = useCategories();
  const stored = useOnboardingDraft((s) => s.drafts[actor.id]);
  const saveDraft = useOnboardingDraft((s) => s.set);
  const clearDraft = useOnboardingDraft((s) => s.clear);

  const draft: Draft = stored ?? { answers: user?.name ? { name: user.name } : {}, log: [] };
  const { answers, log, story } = draft;
  // voice-first start: until the user tells their story (or chooses step-by-step)
  const [stepMode, setStepMode] = useState(false);
  // which story the start screen asks for; a vendor never has to "sound like" one to get the right path
  const [introRole, setIntroRole] = useState<OnbRole>("client");
  const intro = !story && log.length === 0 && !stepMode;
  // once the story or the role step says «vendor», the rest happens in the vendor form (prefilled from the draft)
  const isVendor = answers.role === "vendor";
  useEffect(() => {
    if (isVendor) router.replace(routes.onboardingVendor);
  }, [isVendor, router]);
  const step = currentStep(answers);
  const def = STEPS[step];

  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState<string | null>(null);
  const [multi, setMulti] = useState<CategoryId[]>([]);
  const [finishing, setFinishing] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);

  const cat = (id: string) => l(categories.find((c) => c.id === id)?.name);
  const question = (s: StepId, language = locale): string =>
    translate(language, s === "summary"
      ? (answers.role === "vendor" ? "onboarding.q.summaryVendor" : "onboarding.q.summaryClient")
      : `onboarding.q.${s}` as MessageKey);

  /** What the assistant says right after a reply, before the next question */
  function ackLines(e: LogEntry, a: Answers): string[] {
    if (e.filled.includes("name") && a.name) return [t("onboarding.ack.name", { name: a.name.split(" ")[0] })];
    if (e.filled.includes("role") && a.role) {
      const extra = describe(
        e.filled.filter((f) => f !== "role"),
        a,
      );
      return [t(`onboarding.ack.${a.role}`), ...(extra ? [t("onboarding.ack.noted", { list: extra })] : [])];
    }
    const extra = describe(e.filled.slice(1), a);
    return extra ? [t("onboarding.ack.noted", { list: extra })] : [];
  }

  /** Short human list of extra details picked up from one message */
  function describe(steps: StepId[], a: Answers): string {
    return steps
      .map((s) => {
        if (s === "eventType") return eventTitle(a, t).toLowerCase();
        if (s === "category" && a.category) return cat(a.category).toLowerCase();
        if (s === "phone" && a.phone) return a.phone;
        if (s === "date" && a.date) return date(a.date, "d MMMM yyyy");
        if (s === "city" && a.city) return l(CITIES[a.city]);
        if (s === "guests" && a.guests) return tn("common.guests", a.guests);
        if (s === "budget" && a.budget) return money(a.budget);
        return "";
      })
      .filter(Boolean)
      .join(", ");
  }

  // ── transcript derived from the log ──
  const bubbles = useMemo(() => {
    const out: Bubble[] = [];
    let asked: StepId | null = null;
    let pendingAck: string[] = [];
    // the model's own wording of the next question, if it asked for the step that really comes next
    let pendingAsk: { step: StepId; text: string } | null = null;
    const userTexts: string[] = [];
    const language = () => conversationLanguage(userTexts, locale);
    const ask = (s: StepId) => (pendingAsk?.step === s && pendingAsk.text ? pendingAsk.text : question(s, language()));
    // answers as they were after each reply, to phrase acks
    let running: Answers = user?.name ? { name: user.name } : {};
    if (story) {
      out.push({ from: "bot", lines: [t(answers.role === "vendor" ? "onboarding.intro.bubbleVendor" : "onboarding.intro.bubble")], key: "hello" });
      out.push({ from: "user", text: story.text, key: "story" });
      userTexts.push(story.text);
      running = replay(running, { step: "name", text: story.text, filled: story.filled }, answers);
      const lines: string[] = [];
      if (story.filled.includes("name") && running.name) lines.push(t("onboarding.ack.name", { name: running.name.split(" ")[0] }));
      if (story.filled.includes("role") && running.role === "vendor") lines.push(t("onboarding.ack.vendor"));
      const extra = describe(story.filled, running);
      if (extra) lines.push(t("onboarding.ack.noted", { list: extra }));
      pendingAck = story.say
        ? [story.say]
        : lines.length
          ? step === "summary"
            ? lines
            : [...lines, t("onboarding.ack.storyMore")]
          : [t("onboarding.ack.storyNone")];
      pendingAsk = story.ask ?? null;
    } else {
      const firstStep: StepId = running.name ? "role" : "name";
      const hello = running.name ? t("onboarding.q.helloName", { name: running.name.split(" ")[0] }) : t("onboarding.q.hello");
      out.push({ from: "bot", lines: [hello, question(firstStep)], key: "hello" });
      asked = firstStep;
    }

    log.forEach((e, i) => {
      if (e.step !== asked) {
        out.push({ from: "bot", lines: [...pendingAck, ask(e.step)], key: `q${i}` });
        asked = e.step;
      } else if (pendingAck.length) {
        out.push({ from: "bot", lines: pendingAck, key: `a${i}` });
      }
      pendingAck = [];
      pendingAsk = null;
      out.push({ from: "user", text: e.text, key: `u${i}` });
      userTexts.push(e.text);
      if (!e.filled.length) {
        // not an answer: the assistant reacts to what was said (greets back, answers) and asks again in other words
        const again = e.ask?.step === e.step && e.ask.text ? e.ask.text : e.say ? question(e.step, language()) : null;
        const lines = e.say !== undefined ? [e.say, again ?? ""].filter(Boolean) : [translate(language(), RETRY_KEYS[e.step] ?? "onboarding.retry.default")];
        out.push({ from: "bot", lines, key: `r${i}` });
        return;
      }
      running = replay(running, e, answers);
      pendingAck = e.say ? [e.say] : ackLines(e, running);
      pendingAsk = e.ask ?? null;
    });

    if (thinking) {
      out.push({ from: "user", text: thinking, key: "pending" });
    } else {
      // asking again the same step after a successful reply happens after «Изменить» on the summary
      const reask = step !== asked || (log.length > 0 && log[log.length - 1].filled.length > 0);
      if (reask || pendingAck.length)
        out.push({ from: "bot", lines: reask ? [...pendingAck, ask(step)] : pendingAck, key: `q-${step}-${log.length}` });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log, answers, step, thinking, locale, story]);

  // typing indicator: reveal each new assistant message after a short pause
  const botCount = bubbles.filter((b) => b.from === "bot").length;
  const [revealed, setRevealed] = useState(() => (stored?.log.length ? botCount : 0));
  // after «Назад» there are fewer messages than revealed; clamp instead of syncing state
  const shown = Math.min(revealed, botCount);
  useEffect(() => {
    if (revealed === botCount) return;
    const id = setTimeout(() => setRevealed(botCount), revealed > botCount ? 0 : TYPING_MS);
    return () => clearTimeout(id);
  }, [botCount, revealed]);
  const typing = shown < botCount || !!thinking;
  let seenBots = 0;
  const visible = bubbles.filter((b) => b.from === "user" || ++seenBots <= shown);
  const ready = !typing;

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [visible.length, typing, step]);

  // ── state updates ──
  function commit(entry: Omit<LogEntry, "filled">, patch: Partial<Answers> | null) {
    const next = patch ? mergeAnswers(answers, patch) : answers;
    const filled = patch ? filledSteps(answers, next) : [];
    saveDraft(actor.id, { ...draft, answers: next, log: [...log, { ...entry, filled }] });
    setMulti([]);
  }

  /** The chat as the model sees it: what is known, what is missing, the last lines */
  function talkContext(a: Answers) {
    const known: Record<string, string> = {};
    if (a.name) known.name = a.name;
    if (a.role) known.role = a.role;
    if (a.eventType) known.event = eventTitle(a, t);
    if (a.date) known.date = a.date;
    if (a.city) known.city = l(CITIES[a.city]) || a.city;
    if (a.guests) known.guests = String(a.guests);
    if (a.budget !== undefined) known.budget = a.budget ? String(a.budget) : "not decided";
    if (a.priorities) known.priorities = a.priorities.join(", ") || "none";
    const pathOf: Answers = a.role ? a : { ...a, role: "client" };
    const missing = stepsFor(pathOf).filter((s) => s !== "summary" && (STEPS[s].field ? a[STEPS[s].field!] === undefined : false));
    const history = bubbles
      .slice(-8)
      .map((b) => (b.from === "bot" ? { from: "bot" as const, text: b.lines.join(" ").slice(0, 1000) } : { from: "user" as const, text: b.text.slice(0, 1000) }));
    return { locale, known, missing: a.role ? missing : missing.filter((s) => s !== "role"), history };
  }

  type Talk = { fields: Partial<Answers>; say?: string; ask?: { step: StepId; text: string } };

  /** One message to the model: the facts in it and the assistant's next words (null: no model / offline) */
  async function talk(stepId: string, text: string, a: Answers): Promise<Talk | null> {
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: stepId, text, today: format(new Date(), "yyyy-MM-dd"), talk: talkContext(a) }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { fields?: unknown; say?: string; ask?: string; next?: string | null };
      const fields = sanitizeAiFields(data.fields);
      const next = data.next && data.next in STEPS ? (data.next as StepId) : null;
      return {
        fields,
        say: typeof data.say === "string" ? data.say : undefined,
        ask: next && data.ask ? { step: next, text: data.ask } : undefined,
      };
    } catch {
      return null;
    }
  }

  /** Without a model: a greeting, thanks or «who are you» still gets a human answer before the question */
  function localSay(text: string): string | undefined {
    const kind = smallTalk(text);
    if (!kind) return undefined;
    const first = (answers.name ?? user?.name ?? "").split(" ")[0];
    const language = conversationLanguage([...(story ? [story.text] : []), ...log.map((entry) => entry.text), text], locale);
    if (kind === "hello") return first ? translate(language, "onboarding.small.helloName", { name: first }) : translate(language, "onboarding.small.hello");
    return translate(language, `onboarding.small.${kind}`);
  }

  async function submitStory(raw: string) {
    const text = raw.trim();
    if (!text || thinking) return;
    setInput("");
    setThinking(text);
    const forced = introRole === "vendor" ? "vendor" : undefined;
    const local = parseStory(text, new Date(), forced);
    const base: Answers = user?.name ? { name: user.name } : {};
    // the model reads the story too (Kyrgyz, Uzbek, typos) and answers it like a person
    const reply = await talk("story", text, base);
    const ai = reply?.fields ?? {};
    setThinking(null);
    // the chosen tab wins, then a clear "I offer services" phrase, then the model, then the local guess
    const role = forced ?? (looksLikeVendor(text) ? "vendor" : (ai.role ?? local.role ?? (smallTalk(text) ? undefined : "client")));
    const next = mergeAnswers(base, { ...ai, ...local, ...(role ? { role } : {}) });
    const say = reply?.say ?? localSay(text);
    saveDraft(actor.id, {
      answers: next,
      log: [],
      story: { text, filled: filledSteps(base, next), ...(say ? { say } : {}), ...(reply?.ask ? { ask: reply.ask } : {}) },
    });
  }

  async function submitText(raw: string) {
    const text = raw.trim();
    if (intro) return submitStory(text);
    if (!text || !ready || step === "summary") return;
    setInput("");
    const local = smallTalk(text) === "hello" ? null : parseAnswer(step, text, answers);
    setThinking(text);
    // every typed message goes to the model: it understands all four languages and answers like a person
    const reply = await talk(step, text, answers);
    setThinking(null);
    const own = def.field;
    const fields = smallTalk(text) === "hello" ? {} : { ...(reply?.fields ?? {}), ...(local ?? {}) };
    const patch = own && fields[own] !== undefined ? fields : null;
    const say = reply?.say ?? (patch ? undefined : localSay(text));
    commit({ step, text, ...(say !== undefined ? { say } : {}), ...(reply?.ask ? { ask: reply.ask } : {}) }, patch);
  }

  /** «По шагам» for a vendor: the path is already chosen, so the chat starts with the first vendor question */
  function startSteps() {
    if (introRole !== "vendor") return setStepMode(true);
    const base: Answers = user?.name ? { name: user.name } : {};
    saveDraft(actor.id, {
      answers: mergeAnswers(base, { role: "vendor" }),
      log: [],
      story: { text: t("onboarding.options.role.vendor"), filled: ["role"] },
    });
  }

  function back() {
    if (!log.length && story && ready) {
      // undo the story → back to the voice start
      clearDraft(actor.id);
      setStepMode(false);
      return;
    }
    if (!log.length && stepMode) return setStepMode(false);
    if (!log.length || !ready) return;
    const last = log[log.length - 1];
    const a: Answers = { ...answers };
    for (const st of last.filled) {
      const f = STEPS[st].field;
      if (f) delete a[f];
      if (st === "eventType") delete a.eventTitle;
    }
    saveDraft(actor.id, { ...draft, answers: a, log: log.slice(0, -1) });
    setMulti([]);
  }

  function edit(s: StepId) {
    saveDraft(actor.id, { ...draft, answers: clearStep(answers, s), log });
  }

  async function finish() {
    if (finishing) return;
    setFinishing(true);
    try {
      if (answers.role === "vendor") {
        // one atomic write: profile, first service and first post, so the profile and the feed are not empty from day one
        await signUpVendor({
          ownerName: answers.name ?? user?.name ?? "",
          name: answers.bizName!,
          category: answers.category!,
          city: answers.city!,
          phone: answers.phone ?? undefined,
          tagline: answers.tagline!,
          specs: {},
          photos: [],
          offer: { title: answers.offerTitle!, price: answers.offerPrice!, unit: { ru: "услуга", en: "service" } },
        });
        useSession.getState().setRole("vendor", actor.id);
        toast.success(t("onboarding.doneVendor"));
        clearDraft(actor.id);
        router.replace(routes.vendorHome);
      } else {
        await completeClientOnboarding({
          name: answers.name ?? user?.name ?? "",
          city: answers.city!,
          event: { title: eventTitle(answers, t), date: answers.date!, guests: answers.guests!, budget: answers.budget ?? 0 },
          priorities: answers.priorities ?? [],
        });
        useSession.getState().setRole("client", actor.id);
        // the dialog stays: it becomes the first assistant thread and goes on with picks for the date
        const first = (answers.name ?? user?.name ?? "").split(" ")[0];
        const where = answers.city ? l(CITIES[answers.city]) : "";
        importOnboardingThread({ id: actor.id, role: "client" }, locale, {
          title: eventTitle(answers, t),
          transcript: bubbles.map((b) => (b.from === "bot" ? { from: "bot", text: b.lines.join("\n\n") } : { from: "user", text: b.text })),
          confirmText: t("onboarding.confirm"),
          date: answers.date,
          city: answers.city,
          guests: answers.guests,
          priorities: answers.priorities,
          intro: t("onboarding.picks.intro", {
            name: first ? `, ${first}` : "",
            date: answers.date ? date(answers.date, "d MMMM") : "",
            city: where,
          }),
          outro: t("onboarding.picks.outro"),
          none: t("onboarding.picks.none"),
        });
        clearDraft(actor.id);
        router.replace(routes.assistant);
      }
    } catch (err) {
      console.error(err);
      toast.error(t("common.error"));
      setFinishing(false);
    }
  }

  // ── chips for the current step ──
  const chipLabel = (s: StepId, v: string) => {
    if (s === "city") return l(CITIES[v]);
    if (s === "category" || s === "priorities") return cat(v);
    return t(`onboarding.options.${s}.${v}` as MessageKey);
  };

  const pct = step === "summary" ? 100 : Math.round(progress(answers) * 100);

  return (
    <div className="relative isolate flex h-dvh flex-col">
      <LogoWatermark />
      <header className="shrink-0">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={back}
            disabled={(!log.length && !story && !stepMode) || !ready || finishing}
            aria-label={t("onboarding.back")}
            className="-ml-2 flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-0"
          >
            <ArrowLeft className="size-[18px]" strokeWidth={1.5} />
          </button>
          <Logo className="mx-auto" />
          <span className="w-9 text-right text-xs text-muted-foreground tabular-nums" aria-label={t("onboarding.title")}>
            {pct}%
          </span>
        </div>
        <div
          className="h-px bg-border"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t("onboarding.title")}
        >
          <div className="h-px bg-primary transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
        </div>
      </header>

      {intro ? (
        <div className="flex flex-1 flex-col overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-8">
            <div className="mx-auto mb-8 flex rounded-xl bg-card p-1" role="tablist" aria-label={t("onboarding.q.role")}>
              {(["client", "vendor"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={introRole === r}
                  disabled={!!thinking}
                  // a vendor fills in a form of their own instead of chatting with the assistant
                  onClick={() => (r === "vendor" ? router.push(routes.onboardingVendor) : setIntroRole(r))}
                  className={cn(
                    "h-9 rounded-lg px-4 text-sm transition-colors",
                    introRole === r ? "bg-secondary text-secondary-foreground" : "text-text-secondary hover:text-foreground",
                  )}
                >
                  {t(`onboarding.intro.role.${r}`)}
                </button>
              ))}
            </div>
            <VoiceHero
              key={introRole}
              title={
                introRole === "vendor"
                  ? user?.name
                    ? t("onboarding.intro.vendorTitleName", { name: user.name.split(" ")[0] })
                    : t("onboarding.intro.vendorTitle")
                  : user?.name
                    ? t("onboarding.intro.titleName", { name: user.name.split(" ")[0] })
                    : t("onboarding.intro.title")
              }
              subtitle={t(introRole === "vendor" ? "onboarding.intro.vendorSubtitle" : "onboarding.intro.subtitle")}
              examples={list(introRole === "vendor" ? "onboarding.intro.vendorExamples" : "onboarding.intro.examples")}
              onSend={(text) => void submitStory(text)}
              disabled={!!thinking}
            />
            {thinking ? (
              <p className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground" aria-live="polite">
                <span className="flex gap-1" aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-1.5 rounded-full bg-primary" style={{ animation: `dots 1.2s ${i * 0.16}s infinite` }} />
                  ))}
                </span>
                {t("onboarding.thinking")}
              </p>
            ) : (
              <button
                type="button"
                onClick={startSteps}
                className="mx-auto mt-6 text-sm text-text-secondary underline-offset-4 transition-colors hover:text-foreground hover:underline"
              >
                {t("onboarding.intro.stepByStep")}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-8 pb-6">
            {visible.map((b) =>
              b.from === "user" ? (
                <div key={b.key} className="flex animate-rise justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-secondary px-4 py-2.5 text-md leading-relaxed whitespace-pre-wrap text-secondary-foreground">
                    {b.text}
                  </div>
                </div>
              ) : (
                <BotRow key={b.key}>
                  {b.lines.map((line, i) => (
                    <p key={i} className="text-md leading-relaxed">
                      {line}
                    </p>
                  ))}
                </BotRow>
              ),
            )}
            {typing && (
              <BotRow>
                <span className="flex items-center gap-2 pt-1 text-sm text-muted-foreground" aria-live="polite">
                  <span className="flex gap-1" aria-hidden>
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="size-1.5 rounded-full bg-primary" style={{ animation: `dots 1.2s ${i * 0.16}s infinite` }} />
                    ))}
                  </span>
                  {thinking ? t("onboarding.thinking") : null}
                </span>
              </BotRow>
            )}
            {ready && step === "summary" && (
              <div className="pl-11">
                <SummaryCard answers={answers} onEdit={edit} onConfirm={finish} busy={finishing} />
              </div>
            )}
          </div>
        </div>
      )}

      {(intro || step !== "summary") && (
        <div className="mx-auto w-full max-w-3xl shrink-0 px-4 pb-[max(12px,env(safe-area-inset-bottom))]">
          <div
            className={cn("transition-opacity duration-200", intro && "hidden", ready ? "opacity-100" : "pointer-events-none opacity-0")}
          >
            {def.options && def.kind !== "multi" && (
              <div className="flex flex-wrap gap-2 pb-3">
                {def.options.map((v) =>
                  step === "date" ? (
                    <Chip key={v} onClick={() => commit({ step, text: chipLabel(step, v) }, { date: dateChip(v as never) })}>
                      {chipLabel(step, v)}
                    </Chip>
                  ) : (
                    <Chip key={v} onClick={() => commit({ step, text: chipLabel(step, v) }, choiceAnswer(step, v))}>
                      {step === "category" && <CategoryIcon id={v as CategoryId} className="size-4 text-muted-foreground" />}
                      {chipLabel(step, v)}
                    </Chip>
                  ),
                )}
                {step === "date" && (
                  <Popover open={dateOpen} onOpenChange={setDateOpen}>
                    <PopoverTrigger render={<Chip />}>
                      <CalendarDays className="size-4 text-muted-foreground" strokeWidth={1.5} />
                      {t("onboarding.options.date.pick")}
                    </PopoverTrigger>
                    <PopoverContent className="w-[19rem] p-3" align="start" side="top">
                      <MonthCalendar
                        value={null}
                        onChange={(iso) => {
                          setDateOpen(false);
                          if (iso) commit({ step, text: date(iso, "d MMMM yyyy") }, { date: iso });
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            )}
            {def.kind === "multi" && def.options && (
              <div className="pb-3">
                <div className="flex flex-wrap gap-2">
                  {def.options.map((v) => {
                    const on = multi.includes(v as CategoryId);
                    return (
                      <Chip key={v} pressed={on} onClick={() => setMulti((m) => (on ? m.filter((x) => x !== v) : [...m, v as CategoryId]))}>
                        {on ? (
                          <Check className="size-4 text-primary" />
                        ) : (
                          <CategoryIcon id={v as CategoryId} className="size-4 text-muted-foreground" />
                        )}
                        {chipLabel(step, v)}
                      </Chip>
                    );
                  })}
                </div>
                {multi.length > 0 && (
                  <button
                    type="button"
                    onClick={() => commit({ step, text: multi.map(cat).join(", ") }, { priorities: multi })}
                    className="mt-3 h-10 rounded-xl bg-primary px-5 text-sm text-primary-foreground transition-colors hover:bg-primary-hover"
                  >
                    {t("onboarding.continue")} · {multi.length}
                  </button>
                )}
              </div>
            )}
            {def.optional && (
              <button
                type="button"
                onClick={() => commit({ step, text: t("onboarding.skip") }, skipAnswer(step))}
                className="mb-3 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
              >
                {t("onboarding.skip")}
              </button>
            )}
          </div>
          <Composer
            value={input}
            onChange={setInput}
            onSubmit={(v) => void submitText(v)}
            onStop={() => {}}
            busy={!!thinking}
            placeholder={intro ? t("onboarding.intro.placeholder") : t("onboarding.placeholder")}
            autoFocus={!intro}
          />
        </div>
      )}
    </div>
  );
}

/** Rebuild answers after one reply from the final answers (so acks read the values that reply set) */
function replay(running: Answers, e: LogEntry, final: Answers): Answers {
  const next = { ...running };
  for (const s of e.filled) {
    const f = STEPS[s].field;
    if (f && final[f] !== undefined) (next as Record<string, unknown>)[f] = final[f];
    if (s === "eventType" && final.eventTitle) next.eventTitle = final.eventTitle;
  }
  return next;
}

function BotRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex animate-rise gap-3">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-card">
        <LogoMark className="h-2.5 w-auto" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">{children}</div>
    </div>
  );
}

function Chip({ children, onClick, pressed, ...rest }: React.ComponentProps<"button"> & { pressed?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={cn(
        "flex h-9 items-center gap-2 rounded-lg border px-3 text-sm transition-colors active:translate-y-px",
        pressed
          ? "border-primary/50 bg-secondary text-secondary-foreground"
          : "border-border bg-card text-text-secondary hover:bg-muted hover:text-foreground",
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
