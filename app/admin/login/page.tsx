"use client";

import { LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/store";
import { useI18n } from "@/lib/i18n";
import { routes } from "@/lib/routes";

/**
 * The only entrance to the admin panel (admin.eventusai.app). The password is checked on the server
 * (/api/admin/login), which sets an HttpOnly session cookie; proxy.ts lets /admin pages through only with it.
 */
export default function AdminLogin() {
  const { t } = useI18n();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"wrong" | "tooMany" | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) {
        setError(res.status === 429 ? "tooMany" : "wrong");
        return;
      }
      setPassword("");
      await useAuth.getState().signInAdminPanel();
      router.replace(routes.admin);
    } catch {
      setError("wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <form onSubmit={(e) => void submit(e)} className="flex w-full max-w-sm flex-col items-center rounded-[28px] bg-card p-8 text-center">
        <Logo />
        <span className="mt-6 flex size-14 items-center justify-center rounded-full bg-cream">
          <LockKeyhole className="size-6 text-primary" strokeWidth={1.6} />
        </span>
        <h1 className="display mt-4 text-2xl">{t("adminLogin.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("adminLogin.hint")}</p>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          autoFocus
          maxLength={256}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t("adminLogin.password")}
          aria-label={t("adminLogin.password")}
          aria-invalid={!!error}
          className="mt-6 h-12 w-full rounded-full bg-foreground/[0.045] px-5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        {error && <p className="mt-2 text-sm text-destructive">{t(`adminLogin.${error}`)}</p>}
        <Button type="submit" variant="sun" className="mt-4 h-11 w-full" pending={busy}>
          {t("adminLogin.enter")}
        </Button>
      </form>
    </div>
  );
}
