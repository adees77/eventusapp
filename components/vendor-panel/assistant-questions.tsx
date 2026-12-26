"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { background } from "@/lib/data/use-action";
import { markNotificationsRead, saveVendorKnowledge } from "@/lib/data/actions";
import type { Vendor } from "@/lib/data/types";
import { pullOwnVendorKnowledge } from "@/lib/data/remote/catalog";
import { useAssistantQuestionNotifications } from "@/lib/data/views/messaging";
import { useT } from "@/lib/i18n";
import { useActor } from "@/lib/session";
import { isRealAnswer } from "@/lib/ai/answer-check";

export function AssistantQuestions({ vendor }: { vendor: Vendor }) {
  const t = useT();
  const actor = useActor();
  const notifications = useAssistantQuestionNotifications(actor.id);
  const questions = (vendor.aiKnowledge ?? []).filter((item) => item.source === "client" && !isRealAnswer(item.a));
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const latestQuestion = notifications[0]?.id;
  const vendorId = vendor.id;
  useEffect(() => {
    void pullOwnVendorKnowledge(vendorId).catch(() => {});
  }, [vendorId, latestQuestion]);

  if (!questions.length) return null;

  async function submit(question: string) {
    if (!isRealAnswer(text)) return toast.error(t("appUpdate.answerHint"));
    setBusy(true);
    try {
      await saveVendorKnowledge(vendor.id, question, text);
      if (notifications.length) background(() => markNotificationsRead(notifications.map((n) => n.id)));
      setText("");
      setPicked(null);
      toast.success(t("common.saved"));
    } catch {
      toast.error(t("appUpdate.answerHint"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-2 shrink-0 rounded-2xl bg-card px-4 py-2 text-sm" open={notifications.length > 0 || undefined}>
      <summary className="cursor-pointer font-medium">{t("appUpdate.questions")} · {questions.length}</summary>
      <ul className="mt-2 max-h-44 space-y-2 overflow-y-auto">
        {questions.map((q) => (
          <li className="rounded-xl bg-muted/60 p-2" key={q.id}>
            <button type="button" disabled={busy} onClick={() => { setPicked(picked === q.id ? null : q.id); setText(""); }}
              aria-expanded={picked === q.id} className="w-full text-left hover:text-primary">
              {q.q}
            </button>
            {picked === q.id && (
              <form className="mt-2 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void submit(q.q); }}>
                <textarea rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl bg-card px-3 py-2" placeholder={t("appUpdate.answer")} aria-label={t("appUpdate.answer")} />
                <Button type="submit" size="sm" disabled={busy || !text.trim()}>{t("common.save")}</Button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
