"use client";

import { Eye, EyeOff, Heart, Sparkles } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { PageHeader, Segmented } from "@/components/panel";
import { setPostHidden, setPostPromoted } from "@/lib/data/actions";
import { useAdminPosts } from "@/lib/data/views/admin";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useAction } from "@/lib/data/use-action";

export default function AdminPosts() {
  const { run, isPending } = useAction();
  const { t, l, num } = useI18n();
  const [f, setF] = useState<"recent" | "hidden" | "promoted">("recent");
  const { rows, total, hiddenCount, promotedCount } = useAdminPosts(f);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("profile.tabPosts")} subtitle={t("acab.postsHint", { n: total })} />
      <Segmented
        value={f}
        onChange={setF}
        options={[
          { value: "recent", label: t("acab.recent") },
          { value: "hidden", label: `${t("admin.hidden")} · ${hiddenCount}` },
          { value: "promoted", label: `${t("feed.special")} · ${promotedCount}` },
        ]}
      />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        {rows.map(({ post: p, vendorName, likes }) => (
          <li key={p.id} className={cn("overflow-hidden rounded-2xl bg-card", p.hidden && "opacity-60")}>
            <div className="relative aspect-square bg-muted">
              <Image src={p.photos[0]} alt="" fill sizes="240px" className="object-cover" />
            </div>
            <div className="p-3">
              <div className="truncate text-xs font-medium">{vendorName}</div>
              <p className="mt-0.5 line-clamp-2 text-xs text-text-secondary">{l(p.caption)}</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                  <Heart className="size-3" />
                  {num(likes)}
                </span>
                <button
                  type="button"
                  onClick={() => run(() => setPostHidden(p.id, !p.hidden))}
                  className="inline-flex items-center gap-1 text-xs text-text-secondary hover:text-foreground"
                >
                  {p.hidden ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                  {p.hidden ? t("admin.show") : t("admin.hide")}
                </button>
              </div>
              <button
                type="button"
                disabled={isPending(p.id)}
                aria-pressed={!!p.promoted}
                onClick={() => run(() => setPostPromoted(p.id, !p.promoted), {
                  key: p.id,
                  success: t(p.promoted ? "acab.postUnpromoted" : "acab.postPromoted"),
                })}
                className={cn(
                  "mt-2 flex min-h-8 w-full items-center gap-1.5 rounded-lg px-1.5 text-left text-xs hover:bg-muted disabled:opacity-60",
                  p.promoted ? "text-primary" : "text-text-secondary",
                )}
              >
                <Sparkles className="size-3.5 shrink-0" />
                {t(p.promoted ? "acab.unpromote" : "acab.promote")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
