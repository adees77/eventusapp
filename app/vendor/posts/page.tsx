"use client";

import { Heart, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Empty, PageHeader } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMyVendor } from "@/components/vendor-panel/use-my-vendor";
import { deletePost } from "@/lib/data/actions";
import { PostComposer } from "@/components/vendor-panel/post-composer";
import { useVendorPosts } from "@/lib/data/views/vendor";
import { useI18n } from "@/lib/i18n";
import { useAction } from "@/lib/data/use-action";

export default function VendorPosts() {
  const { run } = useAction();
  const { t, l, num, date } = useI18n();
  const vendor = useMyVendor();
  const { rows: posts } = useVendorPosts(vendor.id);
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("profile.tabPosts")}
        subtitle={t("vcab.postsHint")}
        action={
          <Button className="h-10 px-4" onClick={() => setOpen(true)}>
            <Plus />
            {t("vcab.newPost")}
          </Button>
        }
      />
      {posts.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {posts.map(({ post: p, likes }) => (
            <li key={p.id} className="group overflow-hidden rounded-2xl bg-card">
              <div className="relative aspect-[4/5] bg-muted">
                <Image src={p.photos[0]} alt="" fill sizes="300px" className="object-cover" />
                <button
                  type="button"
                  onClick={() => run(() => deletePost(p.id), { notice: t("vcab.postDeleted") })}
                  className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-card/90 text-muted-foreground opacity-0 shadow-soft transition-opacity group-hover:opacity-100 hover:text-destructive max-lg:opacity-100"
                  aria-label={t("vcab.deletePost")}
                >
                  <Trash2 className="size-4" strokeWidth={1.5} />
                </button>
              </div>
              <div className="p-3">
                <p className="line-clamp-2 text-sm">{l(p.caption)}</p>
                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                  <span>{date(p.createdAt.slice(0, 10), "d MMM")}</span>
                  <span className="inline-flex items-center gap-1">
                    <Heart className="size-3" />
                    {num(likes)}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty action={<Button onClick={() => setOpen(true)}>{t("vcab.newPost")}</Button>}>{t("profile.noPosts")}</Empty>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("vcab.newPost")}</DialogTitle>
          </DialogHeader>
          <PostComposer vendor={vendor} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
