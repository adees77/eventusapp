"use client";

import { PanelLeft, SquarePen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { GuestAccess } from "@/components/layout/guest-access";
import { useAuth } from "@/lib/auth/store";
import { AppUpdates } from "@/components/chat/app-updates";
import { Composer } from "@/components/chat/composer";
import { LogoWatermark } from "@/components/chat/logo-watermark";
import { VoiceHero } from "@/components/chat/voice-hero";
import { MessageList } from "@/components/chat/message-list";
import { ThreadList } from "@/components/chat/thread-list";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useChatStore } from "@/lib/ai/chat-store";
import { useChat } from "@/lib/ai/use-chat";
import { useNextEvent } from "@/lib/data/views/client";
import type { CategoryId } from "@/lib/data/types";
import { useI18n } from "@/lib/i18n";
import { useActor } from "@/lib/session";
import { routes } from "@/lib/routes";

const SUGGESTIONS: CategoryId[] = ["halls", "hosts", "photo"];

export default function AssistantPage() {
  const userId = useAuth((s) => s.userId);
  return userId ? <Assistant /> : <GuestAssistant />;
}

function GuestAssistant() {
  const { t } = useI18n();
  return (
    <section className="relative isolate mx-auto flex w-full max-w-7xl flex-1 flex-col">
      <LogoWatermark />
      <div className="m-auto w-full max-w-2xl px-4 py-6 md:px-8">
        <VoiceHero
          title={t("home.titleEmpty")}
          examples={SUGGESTIONS.map((c) => t(`chat.suggestionPrompts.${c}` as never))}
          onSend={() => {}}
          disabled
        />
      </div>
      <div className="mx-auto w-full max-w-3xl px-3 pb-3 md:px-4">
        <GuestAccess message="guest.assistantAccess" />
        <fieldset disabled className="mt-3 min-w-0 opacity-60">
          <Composer value="" onChange={() => {}} onSubmit={() => {}} onStop={() => {}} busy={false} placeholder={t("chat.placeholderShort")} />
        </fieldset>
      </div>
    </section>
  );
}

function Assistant() {
  const { t } = useI18n();
  const actor = useActor();
  const router = useRouter();
  // the assistant plans events for clients; a vendor works from their own panel
  useEffect(() => {
    if (actor.role === "vendor") router.replace(routes.vendorHome);
  }, [actor.role, router]);
  const allThreads = useChatStore((s) => s.threads);
  const removeThread = useChatStore((s) => s.remove);
  const threads = allThreads.filter((th) => th.userId === actor.id && !th.persona);
  // the open thread is remembered per user: coming back to the assistant shows the same conversation
  const threadId = useChatStore((s) => s.active[actor.id] ?? null);
  const setActive = useChatStore((s) => s.setActive);
  const setThreadId = useCallback((id: string | null) => setActive(actor.id, id), [actor.id, setActive]);
  const [input, setInput] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  // a landing package link prefills the request: /assistant?q=…
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (!q) return;
    setActive(actor.id, null); // a new request starts a new conversation
    setInput(q); // eslint-disable-line react-hooks/set-state-in-effect -- one-time read of the URL
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const thread = threads.find((th) => th.id === threadId) ?? null;
  const { send, stop, status, live, tool, mode, busy } = useChat(thread?.id ?? null, setThreadId);

  const event = useNextEvent(actor.id);

  const scrollRef = useRef<HTMLDivElement>(null);
  const messages = thread?.messages ?? [];
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, live, status]);

  const submit = (text: string) => {
    setInput("");
    void send(text);
  };

  const newChat = () => {
    stop();
    setThreadId(null);
    setInput("");
    setSheetOpen(false);
  };

  const history = (
    <ThreadList
      threads={threads}
      activeId={threadId}
      onSelect={(id) => {
        stop();
        setThreadId(id);
        setSheetOpen(false);
      }}
      onNew={newChat}
      onDelete={(id) => {
        removeThread(id);
      }}
    />
  );

  const empty = messages.length === 0 && !busy;

  return (
    <div className="mx-auto flex h-[calc(100dvh-56px-100px)] w-full max-w-7xl lg:h-[calc(100dvh-64px)] lg:pl-4 xl:pl-6">
      <aside className="hidden w-60 shrink-0 py-6 pr-4 lg:block">{history}</aside>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="left" className="w-72 p-4 pt-12">
          <SheetTitle className="sr-only">{t("chat.history")}</SheetTitle>
          {history}
        </SheetContent>
      </Sheet>

      <section className="relative isolate flex min-w-0 flex-1 flex-col">
        <LogoWatermark />
        <AppUpdates />
        <div className="flex h-12 shrink-0 items-center justify-between px-2 lg:hidden">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label={t("chat.history")}
          >
            <PanelLeft className="size-[18px]" strokeWidth={1.5} />
          </button>
          {!empty && (
            <button
              type="button"
              onClick={newChat}
              className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label={t("chat.newChat")}
            >
              <SquarePen className="size-[18px]" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {empty ? (
          <>
            <div className="flex flex-1 overflow-y-auto">
              <div className="m-auto w-full max-w-2xl animate-rise px-4 py-6 md:px-8">
                <VoiceHero
                  title={event ? t("home.titleEvent") : t("home.greeting")}
                  subtitle={!event ? t("home.greetingHint") : undefined}
                  examples={SUGGESTIONS.map((c) => t(`chat.suggestionPrompts.${c}` as never))}
                  onSend={submit}
                  disabled={busy}
                />
              </div>
            </div>
            <div className="mx-auto w-full max-w-3xl px-3 pb-3 md:px-4">
              <Composer
                value={input}
                onChange={setInput}
                onSubmit={submit}
                onStop={stop}
                busy={busy}
                placeholder={t("chat.placeholderShort")}
              />
            </div>
          </>
        ) : (
          <>
            <div ref={scrollRef} className="flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-8 lg:pt-8">
                <MessageList messages={messages} live={live} status={status} tool={tool} onQuickReply={submit} />
              </div>
            </div>
            <div className="mx-auto w-full max-w-3xl px-4 pb-3">
              <Composer
                value={input}
                onChange={setInput}
                onSubmit={submit}
                onStop={stop}
                busy={busy}
                placeholder={t("chat.placeholderShort")}
              />
              <p className="mt-2 text-center text-xs text-muted-foreground">
                {mode === "mock" ? t("chat.mockNotice") : t("chat.disclaimer")}
              </p>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
