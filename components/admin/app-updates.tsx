"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Section } from "@/components/panel";
import { useT } from "@/lib/i18n";

type Gate = { enabled: boolean; paymentReady: boolean };

async function call(body?: object): Promise<Gate> {
  const res = await fetch("/api/admin/app-updates", body ? {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  } : { cache: "no-store" });
  if (!res.ok) throw new Error("Payment gate unavailable");
  return res.json() as Promise<Gate>;
}

export function AdminAppUpdates() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [gate, setGate] = useState<Gate | null>(null);

  useEffect(() => {
    let active = true;
    void call().then((result) => {
      if (active) setGate(result);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function toggleGate(enabled: boolean) {
    setBusy(true);
    try {
      setGate(await call({ action: "chatGate", enabled }));
      toast.success(t("common.saved"));
    } catch {
      toast.error(t("admin.appUpdates.unavailable"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title={t("admin.appUpdates.gateTitle")}>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={gate?.enabled ?? false} disabled={busy || !gate || (!gate.enabled && !gate.paymentReady)}
          onChange={(e) => void toggleGate(e.target.checked)} />
        {t("admin.appUpdates.gateLabel")}
      </label>
      <p className="mt-2 text-xs text-text-secondary">{t(gate?.paymentReady ? "admin.appUpdates.gateHint" : "admin.appUpdates.paymentNotReady")}</p>
    </Section>
  );
}
