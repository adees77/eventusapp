"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Section, inputClass } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

type Audience = "client" | "vendor" | "all";
type Days = 0 | 7 | 30;
type Gate = { enabled: boolean; paymentReady: boolean };

async function call<T>(body?: object): Promise<T> {
  const res = await fetch("/api/admin/app-updates", body ? {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  } : { cache: "no-store" });
  if (!res.ok) throw new Error("app updates unavailable");
  return res.json() as Promise<T>;
}

export function AdminAppUpdates() {
  const t = useT();
  const [audience, setAudience] = useState<Audience>("all");
  const [days, setDays] = useState<Days>(30);
  const [reinstall, setReinstall] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [gate, setGate] = useState<Gate | null>(null);

  useEffect(() => {
    let active = true;
    void call<Gate>().then((result) => {
      if (active) setGate(result);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  function clearPreview() {
    setPreview(null);
    setSent(null);
  }

  async function send(action: "preview" | "send") {
    if (busy) return;
    setBusy(true);
    try {
      const { count } = await call<{ count: number }>({ action, audience, days, reinstall });
      if (action === "preview") {
        setPreview(count);
        setSent(null);
      } else {
        setSent(count);
        setPreview(null);
      }
    } catch {
      toast.error(t("admin.appUpdates.unavailable"));
    } finally {
      setBusy(false);
    }
  }

  async function toggleGate(enabled: boolean) {
    setBusy(true);
    try {
      setGate(await call<Gate>({ action: "chatGate", enabled }));
      toast.success(t("common.saved"));
    } catch {
      toast.error(t("admin.appUpdates.unavailable"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Section title={t("admin.appUpdates.adminTitle")}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-secondary">{t("admin.appUpdates.adminHint")}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              {t("admin.appUpdates.audience")}
              <select className={inputClass} value={audience} disabled={busy} onChange={(e) => { setAudience(e.target.value as Audience); clearPreview(); }}>
                <option value="all">{t("admin.appUpdates.all")}</option>
                <option value="client">{t("admin.appUpdates.clients")}</option>
                <option value="vendor">{t("admin.appUpdates.vendors")}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {t("admin.appUpdates.activity")}
              <select className={inputClass} value={days} disabled={busy} onChange={(e) => { setDays(Number(e.target.value) as Days); clearPreview(); }}>
                <option value={7}>{t("admin.appUpdates.days7")}</option>
                <option value={30}>{t("admin.appUpdates.days30")}</option>
                <option value={0}>{t("admin.appUpdates.anyActivity")}</option>
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={reinstall} disabled={busy} onChange={(e) => { setReinstall(e.target.checked); clearPreview(); }} />
            {t("admin.appUpdates.reinstall")}
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" disabled={busy} onClick={() => void send("preview")}>{t("admin.appUpdates.preview")}</Button>
            {preview !== null && preview > 0 && (
              <Button type="button" variant="sun" disabled={busy} onClick={() => void send("send")}>{t("admin.appUpdates.send", { n: preview })}</Button>
            )}
            {preview === 0 && <span className="text-sm text-text-secondary" role="status">{t("admin.appUpdates.none")}</span>}
            {sent !== null && <span className="text-sm text-text-secondary" role="status">{t("admin.appUpdates.sent", { n: sent })}</span>}
          </div>
        </div>
      </Section>
      <Section title={t("admin.appUpdates.gateTitle")}>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={gate?.enabled ?? false} disabled={busy || !gate || (!gate.enabled && !gate.paymentReady)}
            onChange={(e) => void toggleGate(e.target.checked)} />
          {t("admin.appUpdates.gateLabel")}
        </label>
        <p className="mt-2 text-xs text-text-secondary">{t(gate?.paymentReady ? "admin.appUpdates.gateHint" : "admin.appUpdates.paymentNotReady")}</p>
      </Section>
    </>
  );
}
