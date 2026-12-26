"use client";

import { ImagePlus, SquarePen, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { toast } from "sonner";
import { AppUpdates } from "@/components/chat/app-updates";
import { AssistantQuestions } from "@/components/vendor-panel/assistant-questions";
import { Composer } from "@/components/chat/composer";
import { MessageList } from "@/components/chat/message-list";
import { Switch } from "@/components/ui/switch";
import { updateVendor } from "@/lib/data/actions";
import { useAction } from "@/lib/data/use-action";
import { useChatStore } from "@/lib/ai/chat-store";
import { useChat } from "@/lib/ai/use-chat";
import type { ChatPhotos } from "@/lib/ai/vendor-self-exec";
import { assistantKnowledge, useOwnVendor } from "@/lib/data/views/vendor";
import { useI18n } from "@/lib/i18n";
import { readPhoto } from "@/lib/photos";
import { useActor } from "@/lib/session";

const STARTERS = ["fill", "post", "direction"] as const;
const MAX_PHOTOS = 20;

/**
 * The vendor's own assistant: it reads the profile, asks the questions clients would ask and saves the
 * answers for the client-facing assistant, adds directions and services, and publishes posts from photos
 * sent right here. Manual publishing in «+» stays as it was.
 */
export default function VendorAssistantPage() {
  const { t, tn } = useI18n();
  const actor = useActor();
  const { run, pending } = useAction();
  const vendor = useOwnVendor();
  const threads = useChatStore((s) => s.threads);
  const thread = useMemo(
    () => threads.find((th) => th.userId === actor.id && th.persona === "vendor") ?? null,
    [threads, actor.id],
  );
  const removeThread = useChatStore((s) => s.remove);
  // one object for the whole visit: the chat hook reads it when it runs a tool, so a photo attached right
  // before sending is already there (a new object would reach the hook only on the next render)
  const [photos] = useState<ChatPhotos>(() => ({ list: [], posted: new Set() }));
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  // photos picked but not sent yet: they go out with the next message
  const [staged, setStaged] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const { send, stop, status, live, tool, mode, busy } = useChat(thread?.id ?? null, () => {}, { persona: "vendor", photos });

  const messages = thread?.messages ?? [];
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, live, status]);

  const pick = async (files: FileList | null) => {
    if (!files) return;
    const room = MAX_PHOTOS - photos.list.length - staged.length;
    const list = Array.from(files).slice(0, Math.max(0, room));
    try {
      const urls = await Promise.all(list.map((f) => readPhoto(f, 1600)));
      setStaged((s) => [...s, ...urls]);
    } catch {
      toast.error(t("vassist.photoFailed"));
    }
  };

  const submit = (raw: string) => {
    let text = raw.trim();
    if (staged.length) {
      const from = photos.list.length + 1;
      const nums = staged.map((_, i) => from + i);
      // the model sees photos only as numbers: the note tells it which ones came with this message
      text = `${text || t("vassist.photosOnly")}\n\n[${t("vassist.attached", { nums: nums.join(", ") })}]`;
      photos.list.push(...staged);
      setStaged([]);
      redraw();
    }
    if (!text) return;
    setInput("");
    void send(text);
  };

  const reset = () => {
    stop();
    if (thread) removeThread(thread.id);
    photos.list.splice(0);
    photos.posted.clear();
    redraw();
    setStaged([]);
  };

  if (!vendor) return null;
  const knowledge = assistantKnowledge(vendor);
  const empty = messages.length === 0 && !busy;

  return (
    <div className="flex h-[calc(100dvh-56px-180px)] flex-col lg:h-[calc(100dvh-64px-120px)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="display text-2xl">{t("vassist.title")}</h1>
          <p className="mt-1 text-sm text-text-secondary">{t("vassist.lead")}</p>
        </div>
        {!empty && (
          <button
            type="button"
            onClick={reset}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label={t("chat.newChat")}
          >
            <SquarePen className="size-[18px]" strokeWidth={1.5} />
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center gap-4 rounded-2xl bg-card px-4 py-3">
        <label className="min-w-0 flex-1" htmlFor="ai-assistant">
          <span className="block text-sm font-medium">{t("vp.aiTitle")}</span>
          <span className="block text-xs text-text-secondary">{t("vp.aiHint")}</span>
        </label>
        <Switch
          id="ai-assistant"
          checked={vendor.aiAssistant !== false}
          disabled={pending}
          onCheckedChange={(on) => void run(() => updateVendor(vendor.id, { aiAssistant: on }), { success: on ? t("vp.aiOn") : t("vp.aiOff") })}
        />
      </div>

      {(knowledge.percent < 100 || knowledge.pending > 0) && (
        <p className="mt-3 text-sm text-text-secondary">
          {t("vcab.aiKnows", { p: knowledge.percent })}
          {knowledge.pending > 0 && ` · ${tn("vcab.aiPending", knowledge.pending)}`}
        </p>
      )}

      <AppUpdates />
      <AssistantQuestions vendor={vendor} />
      <div ref={scrollRef} className="mt-4 min-h-0 flex-1 overflow-y-auto">
        {empty ? (
          <div className="flex flex-wrap gap-2 pt-2">
            {STARTERS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => submit(t(`vassist.starter.${k}` as never))}
                className="rounded-full bg-cream px-4 py-2 text-sm transition-colors hover:bg-foreground/10"
              >
                {t(`vassist.starter.${k}` as never)}
              </button>
            ))}
          </div>
        ) : (
          <div className="pb-6">
            <MessageList messages={messages} live={live} status={status} tool={tool} onQuickReply={submit} />
            {photos.list.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {photos.list.map((src, i) => (
                  <div key={i} className="relative size-14 overflow-hidden rounded-xl">
                    <Image src={src} alt="" fill unoptimized className="object-cover" />
                    <span className="absolute bottom-0.5 left-0.5 rounded-full bg-ink/80 px-1.5 text-[10px] text-white">
                      {photos.posted.has(i + 1) ? t("vassist.posted") : i + 1}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="shrink-0 pt-2">
        {staged.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {staged.map((src, i) => (
              <div key={i} className="relative size-16 overflow-hidden rounded-xl">
                <Image src={src} alt="" fill unoptimized className="object-cover" />
                <button
                  type="button"
                  onClick={() => setStaged((s) => s.filter((_, j) => j !== i))}
                  className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-ink/80 text-white"
                  aria-label={t("common.delete")}
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy || photos.list.length + staged.length >= MAX_PHOTOS}
            className="mb-1 flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground/[0.045] text-foreground transition-colors hover:bg-foreground/10 disabled:opacity-40"
            aria-label={t("vassist.attach")}
          >
            <ImagePlus className="size-5" strokeWidth={1.75} />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              void pick(e.target.files);
              e.target.value = "";
            }}
          />
          <div className="min-w-0 flex-1">
            <Composer
              value={input}
              onChange={setInput}
              onSubmit={submit}
              onStop={stop}
              busy={busy}
              placeholder={staged.length ? t("vassist.photoPlaceholder") : t("vassist.placeholder")}
            />
          </div>
        </div>
        {mode === "mock" && <p className="mt-2 text-center text-xs text-muted-foreground">{t("chat.mockNotice")}</p>}
      </div>
    </div>
  );
}
