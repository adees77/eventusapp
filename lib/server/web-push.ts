import "server-only";
import webPush from "web-push";
import { adminRpc } from "@/lib/admin/db";
import type { Locale } from "@/lib/data/types";

const PUSH_HOSTS = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
]);

export function trustedPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && !url.username && !url.password && !url.hash &&
      (PUSH_HOSTS.has(url.hostname) || url.hostname.endsWith(".push.apple.com") || url.hostname.endsWith(".notify.windows.com"));
  } catch {
    return false;
  }
}

type Keys = { publicKey: string; privateKey: string };

export async function getWebPushKeys(create = false): Promise<Keys | null> {
  const found = await adminRpc<Keys | null>("eventus_push_keys");
  if (!found.ok || found.data || !create) return found.ok ? found.data : null;
  const candidate = webPush.generateVAPIDKeys();
  const saved = await adminRpc<Keys | null>("eventus_push_keys", {
    p_public: candidate.publicKey,
    p_private: candidate.privateKey,
  });
  return saved.ok ? saved.data : null;
}

const COPY: Record<Locale, Record<"question" | "answer" | "broadcast", string>> = {
  ru: { broadcast: "Новое сообщение от Eventus", question: "ИИ нужна подсказка, чтобы ответить клиенту", answer: "Исполнитель уточнил ответ на ваш вопрос" },
  ky: { broadcast: "Eventus’тан жаңы билдирүү", question: "Кардарга жооп берүү үчүн ЖИге жардамыңыз керек", answer: "Аткаруучу сурооңузга жооп берди" },
  uz: { broadcast: "Eventus’dan yangi xabar", question: "Mijozga javob berish uchun AI yordamingizga muhtoj", answer: "Ijrochi savolingizga javob berdi" },
  en: { broadcast: "New message from Eventus", question: "Your assistant needs a detail to answer a client", answer: "The vendor answered your question" },
};

type Delivery = {
  kind: "question" | "answer" | "broadcast";
  href: string;
  userId: string;
  subscriptions: (webPush.PushSubscription & { locale: Locale })[];
};

export async function deliverWebPush(ticket: string) {
  const claim = await adminRpc<Delivery | null>("eventus_push_claim", { p_token: ticket });
  if (!claim.ok) throw new Error("Push delivery could not be claimed");
  const job = claim.data;
  if (!job?.subscriptions.length) return null;
  const keys = await getWebPushKeys();
  if (!keys) throw new Error("Push delivery keys are unavailable");

  const attempts = await Promise.all(job.subscriptions.map(async (subscription) => {
    if (!trustedPushEndpoint(subscription.endpoint)) return { failure: "unsupported_endpoint" } as const;
    const copy = COPY[subscription.locale] ?? COPY.ru;
    try {
      await webPush.sendNotification(subscription, JSON.stringify({
        body: copy[job.kind],
        href: job.href,
      }), { TTL: 3600, timeout: 5000, vapidDetails: { subject: "mailto:support@eventusai.app", ...keys } });
      return { accepted: true } as const;
    } catch (error) {
      const status = error instanceof webPush.WebPushError ? error.statusCode : undefined;
      if (status === 404 || status === 410) {
        await adminRpc("eventus_push_remove_expired", {
          p_user: job.userId,
          p_endpoint: subscription.endpoint,
          p_p256dh: subscription.keys.p256dh,
        });
      } else {
        console.warn("[web-push] delivery failed", status ?? "network");
      }
      return { failure: status ?? "network" } as const;
    }
  }));
  return {
    accepted: attempts.filter((attempt) => "accepted" in attempt).length,
    failures: attempts.flatMap((attempt) => "failure" in attempt ? [attempt.failure] : []),
  };
}
