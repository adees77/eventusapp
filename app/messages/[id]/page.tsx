"use client";

import { format } from "date-fns";
import { ArrowLeft, ArrowUp, Sparkles } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { BookingSummary } from "@/components/booking/booking-summary";
import { StatusBadge } from "@/components/booking/status-badge";
import { DealCard, EscrowBadge } from "@/components/booking/deal-card";
import { isRequestBooking, RequestCard } from "@/components/booking/request-card";
import { paymentsEnabled } from "@/lib/payments/provider";
import { LogoWatermark } from "@/components/chat/logo-watermark";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Monogram, VerifiedSeal } from "@/components/vendor/badges";
import { demoFeature } from "@/lib/demo/mode";
import { markRead, postAssistantReply, sendAutoReply, sendMessage } from "@/lib/data/actions";
import type { VendorChatReply } from "@/lib/ai/vendor-protocol";
import { readAssistantRequest, useThread } from "@/lib/data/views/messaging";
import { dealsOnServer, pullDeals } from "@/lib/data/remote/deals";
import { liveAccessToken } from "@/lib/auth/supabase";
import { useI18n } from "@/lib/i18n";
import { useActor } from "@/lib/session";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { background, useAction } from "@/lib/data/use-action";

export default function ThreadPage() {
  return (
    <Suspense>
      <Thread />
    </Suspense>
  );
}

function Thread() {
  const { id } = useParams<{ id: string }>();
  const { t, l, list, money, locale: uiLocale, date: fmt } = useI18n();
  const actor = useActor();
  const { conversation: conv, messages, booking, offer, vendor, name, canSend, suggested, assistant, paymentLocked } = useThread(actor, id);
  const params = useSearchParams();
  // «Узнать цену» opens the chat with the question typed in (?draft=…); the client sends it themselves
  const [text, setText] = useState(() => params.get("draft")?.slice(0, 500) ?? "");
  const [typing, setTyping] = useState(false);
  const [dealOpen, setDealOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const { run, pending } = useAction();

  const allowed = !!conv;
  const lastAt = messages[messages.length - 1]?.createdAt;

  useEffect(() => {
    if (conv && allowed && lastAt && conv.readAt[actor.id] !== lastAt && (conv.readAt[actor.id] ?? "") < lastAt) {
      background(() => markRead(conv.id));
    }
  }, [conv, allowed, lastAt, actor.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, typing]);

  if (!conv || !allowed || !vendor) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sm text-text-secondary">
        {t("messages.notFound")}
        <Link href={routes.inbox} className="text-primary hover:underline">
          {t("messages.title")}
        </Link>
      </div>
    );
  }

  const isVendor = actor.role === "vendor";
  const dealPanel = booking && offer && (
    <>
      <BookingSummary
        compact
        vendor={vendor}
        offer={offer}
        date={booking.date}
        qty={booking.qty}
        total={booking.total}
        prepay={booking.prepayAmount}
      />
      <div className="flex items-center justify-between px-1">
        <StatusBadge status={booking.status} />
        {booking.status === "pending" && actor.id === booking.clientId && paymentsEnabled() && !booking.requestedAt && (
          <Link href={routes.checkout(booking.id)} className="text-sm text-primary hover:underline">
            {t("escrow.pay")}
          </Link>
        )}
      </div>
      {isRequestBooking(booking) ? (
        <RequestCard booking={booking} />
      ) : (
        <>
          <DealCard booking={booking} />
          <p className="px-1 text-2xs leading-relaxed text-muted-foreground">{t("escrow.refundPolicy")}</p>
        </>
      )}
    </>
  );

  async function send() {
    const clean = text.trim();
    if (!clean) return;
    let sent = false;
    await run(() => sendMessage(conv!.id, clean), { onSuccess: () => (sent = true) });
    if (!sent) return;
    setText("");
    if (params.get("draft")) window.history.replaceState(null, "", routes.chat(conv!.id));
    // the vendor's AI assistant answers in their name (marked as AI) until the vendor writes here themselves
    const live = actor.role === "client" && dealsOnServer(actor.id);
    const req = actor.role === "client" && !live ? readAssistantRequest(actor, conv!.id, uiLocale) : null;
    if (live || req) {
      setTyping(true);
      try {
        if (live) {
          // live: the server checks the rules, writes the reply into the chat; we fetch it
          const token = await liveAccessToken();
          const res = await fetch("/api/vendor-chat", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
            body: JSON.stringify({ locale: uiLocale, conversationId: conv!.id }),
          });
          if (res.ok) await pullDeals(actor.id);
        } else if (req) {
          const res = await fetch("/api/vendor-chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req) });
          if (res.ok) {
            const reply = (await res.json()) as VendorChatReply;
            if (reply.text) await run(() => postAssistantReply(conv!.id, reply.text, reply.offerIds, reply.questions));
          }
        }
      } catch {
        // network trouble: the message is delivered, the vendor answers by hand
      } finally {
        setTyping(false);
      }
      return;
    }
    // DEMO: vendor answers on its own so a solo presenter sees a live chat
    if (actor.role === "client" && demoFeature("vendorAutoReply")) {
      const vendorCount = messages.filter((m) => m.senderId === vendor!.ownerId).length;
      const replies = list("messages.autoReplies");
      setTimeout(() => setTyping(true), 600);
      setTimeout(() => {
        setTyping(false);
        background(() => sendAutoReply(conv!.id, replies[vendorCount % replies.length]));
      }, 2400);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 px-3 py-3 lg:px-5">
        <Link
          href={routes.inbox}
          className="flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-muted lg:hidden"
          aria-label={t("common.back")}
        >
          <ArrowLeft className="size-4" />
        </Link>
        <Monogram name={name} className="size-9 rounded-full text-sm" />
        <div className="min-w-0 flex-1">
          {isVendor ? (
            <div className="truncate text-sm font-medium">{name}</div>
          ) : (
            <span className="flex min-w-0 items-center gap-1">
              <Link href={routes.vendor(vendor.slug)} className="truncate text-sm font-medium hover:underline">
                {name}
              </Link>
              {vendor.verified && <VerifiedSeal className="shrink-0 [&_svg]:size-3.5" />}
            </span>
          )}
          <div className="text-xs text-muted-foreground">
            {typing ? t("messages.typing") : isVendor ? t("vp.client") : assistant ? t("messages.aiAnswers") : t("vendor.response", { n: vendor.responseMinutes })}
          </div>
        </div>
      </header>

      {booking && offer && (
        <div className="flex items-center gap-3 bg-background/60 px-3 py-2.5 lg:px-5 xl:hidden">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm">{l(offer.title)}</div>
            {isRequestBooking(booking) ? <StatusBadge status={booking.status} /> : <EscrowBadge booking={booking} />}
          </div>
          <Button variant="outline" className="h-9" onClick={() => setDealOpen(true)}>
            {t(isRequestBooking(booking) ? "booking.req.title" : "escrow.title")}
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div className="relative isolate flex min-w-0 flex-1 flex-col">
          <LogoWatermark />
          <div className="flex-1 overflow-y-auto px-3 py-5 lg:px-5">
            {isVendor && assistant && (
              <div className="mx-auto mb-4 flex max-w-md items-start gap-2.5 rounded-2xl bg-secondary px-4 py-3 text-xs leading-relaxed text-secondary-foreground">
                <Sparkles className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
                <span>
                  {t("messages.aiVendorBanner")}{" "}
                  <Link href={routes.vendorAssistant} className="underline underline-offset-2">
                    {t("messages.aiSettings")}
                  </Link>
                </span>
              </div>
            )}
            <ul className="flex flex-col gap-2">
              {messages.map((m, i) => {
                const mine = m.senderId === actor.id;
                const prev = messages[i - 1];
                const day = format(new Date(m.createdAt), "yyyy-MM-dd");
                const newDay = !prev || format(new Date(prev.createdAt), "yyyy-MM-dd") !== day;
                return (
                  <li key={m.id} className="flex flex-col">
                    {newDay && <div className="my-3 text-center text-xs text-muted-foreground">{fmt(day, "d MMMM")}</div>}
                    {m.system ? (
                      <div className="my-1 self-center px-3 py-1 text-xs text-muted-foreground">
                        {t(`messages.system.${m.text}` as never)}
                      </div>
                    ) : (
                      <div className={cn("flex max-w-[80%] flex-col", mine ? "self-end items-end" : "self-start items-start")}>
                        <div
                          className={cn(
                            "rounded-2xl px-3.5 py-2 text-md leading-relaxed whitespace-pre-wrap",
                            mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted text-foreground",
                          )}
                        >
                          {m.text}
                        </div>
                        {m.offerIds?.map((oid) => {
                          const o = suggested[oid];
                          if (!o) return null;
                          const photo = o.photos[0] ?? vendor.cover;
                          return (
                            <div key={oid} className="mt-1.5 w-72 max-w-full overflow-hidden rounded-3xl bg-card shadow-soft">
                              {photo && (
                                <div className="relative aspect-[4/3] w-full bg-muted">
                                  <Image src={photo} alt={l(o.title)} fill sizes="288px" className="object-cover" />
                                </div>
                              )}
                              <div className="flex items-center gap-3 p-2.5 pl-3.5">
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm">{l(o.title)}</span>
                                <span className="block text-xs text-text-secondary tabular-nums">
                                  {money(o.price)} · {l(o.unit)}
                                </span>
                              </span>
                              {!isVendor && (
                                <Link
                                  href={routes.book(o.id)}
                                  className="flex h-9 shrink-0 items-center rounded-full bg-sun px-3.5 text-xs font-medium text-sun-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--sun),black_7%)]"
                                >
                                  {t("vendor.book")}
                                </Link>
                              )}
                              </div>
                            </div>
                          );
                        })}
                        <span className="mt-1 flex items-center gap-1 px-1 text-2xs text-muted-foreground tabular-nums">
                          {m.ai && (
                            <>
                              <Sparkles className="size-2.5" strokeWidth={2} aria-hidden />
                              {t("messages.aiMark")} ·
                            </>
                          )}
                          {format(new Date(m.createdAt), "HH:mm")}
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
              {typing && (
                <li className="self-start rounded-2xl rounded-bl-md bg-muted px-4 py-3" aria-live="polite">
                  <span className="flex gap-1" aria-label={t("messages.typing")}>
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="size-1.5 rounded-full bg-muted-foreground"
                        style={{ animation: `dots 1.2s ${i * 0.16}s infinite` }}
                      />
                    ))}
                  </span>
                </li>
              )}
            </ul>
            <div ref={endRef} />
          </div>

          {paymentLocked && (
            <p className="border-t border-border px-4 py-3 text-sm text-text-secondary">
              {t("appUpdate.chatLocked")} <Link href={routes.vendorAssistant} className="text-primary underline">{t("nav.assistant")}</Link>
            </p>
          )}
          {canSend && (
            <form
              className="flex items-end gap-2 p-3 lg:px-5"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send();
                  }
                }}
                rows={1}
                maxLength={4000}
                placeholder={t("messages.placeholder")}
                aria-label={t("messages.placeholder")}
                className="max-h-32 min-h-11 flex-1 resize-none rounded-[22px] bg-background px-4 py-2.5 text-[16px] outline-none md:text-md placeholder:text-muted-foreground focus-visible:border-ring"
              />
              <button
                type="submit"
                disabled={!text.trim() || pending}
                aria-busy={pending || undefined}
                aria-label={t("messages.send")}
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-[background-color,opacity] hover:bg-primary-hover active:scale-[0.97] disabled:opacity-30"
              >
                <ArrowUp className="size-[18px]" />
              </button>
            </form>
          )}
        </div>
        {booking && offer && (
          <aside className="hidden w-[340px] shrink-0 flex-col gap-3 overflow-y-auto p-4 xl:flex">{dealPanel}</aside>
        )}
      </div>
      {booking && offer && (
        <Sheet open={dealOpen} onOpenChange={setDealOpen}>
          <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-4 pt-10">
            <SheetTitle className="sr-only">{t("escrow.title")}</SheetTitle>
            <div className="flex flex-col gap-3">{dealPanel}</div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
