"use client";

import { ArrowLeft, ExternalLink, Files, MoreHorizontal, Send, Trash2, UsersRound } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { DesignEditor } from "@/components/invitation/editor/design-editor";
import { QuickEditor } from "@/components/invitation/editor/quick-editor";
import { SharePanel } from "@/components/invitation/editor/share-panel";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteInvitation, duplicateInvitation } from "@/lib/data/actions";
import { can } from "@/lib/data/policies";
import { useInvitation, useInvitationsSync } from "@/lib/data/views/client";
import { renamedInvitation } from "@/lib/data/remote/invitations";
import { useI18n } from "@/lib/i18n";
import { invitationStats } from "@/lib/invitations/design";
import { useActor } from "@/lib/session";
import { routes } from "@/lib/routes";
import { useAction } from "@/lib/data/use-action";

export default function InvitationEditorPage() {
  return (
    <Suspense>
      <Editor />
    </Suspense>
  );
}

function Editor() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { run, pending } = useAction();
  const { t } = useI18n();
  const actor = useActor();
  const inv = useInvitation(id);
  const synced = useInvitationsSync(actor.id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // the editor is only the design; guests and answers moved to the invitations list (old links land there)
  const asked = params.get("tab");
  const oldStats = asked === "stats" || asked === "guests";
  useEffect(() => {
    if (oldStats) router.replace(routes.invitationStats(id));
  }, [oldStats, id, router]);
  const sharing = asked === "share";
  const setSharing = (on: boolean) => router.replace(routes.invitation(id, on ? "share" : undefined), { scroll: false });

  // an old local invitation got its server id while open here: follow it
  const moved = !inv && synced ? renamedInvitation(id) : undefined;
  useEffect(() => {
    if (moved) router.replace(routes.invitation(moved));
  }, [moved, router]);
  // opened from a link or on another device: wait for the server's copy before saying «not found»
  if (!inv && (!synced || moved)) return <div className="m-auto py-24" role="status" aria-busy="true" />;
  if (!inv || !can.manageInvitation(actor, inv.ownerId)) {
    return (
      <div className="mx-auto flex max-w-sm flex-1 flex-col items-center justify-center gap-3 px-4 py-24 text-center">
        <p className="font-heading tracking-[-0.025em] text-2xl">{t("invitations.notFound")}</p>
        <Link href={routes.invitations} className="text-sm text-primary">
          {t("invitations.back")}
        </Link>
      </div>
    );
  }

  const s = invitationStats(inv);

  return (
    <div className="flex h-[calc(100dvh-56px-100px)] flex-col lg:h-[calc(100dvh-64px)]">
      <header className="flex h-14 shrink-0 items-center gap-2 bg-background px-2 md:px-4">
        <Link
          href={routes.invitations}
          className="flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-muted"
          aria-label={t("invitations.back")}
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{inv.names || t(`invitations.occasions.${inv.occasion}`)}</div>
          <div className="truncate text-xs text-muted-foreground">
            {t(`invitations.occasions.${inv.occasion}`)} · {t("inv.headStats", { coming: s.persons, guests: s.guests })}
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <Button variant="outline" className="h-9 px-3 max-sm:hidden" onClick={() => window.open(routes.publicInvitation(inv.id), "_blank")}>
            <ExternalLink />
            {t("inv.preview")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  className="flex size-9 items-center justify-center rounded-lg text-text-secondary hover:bg-muted"
                  aria-label={t("common.more")}
                />
              }
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={() => router.push(routes.invitationStats(inv.id))}>
                <UsersRound className="size-4" />
                {t("inv.guestsAndAnswers")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={async () => {
                  const copy = await run(() => duplicateInvitation(inv.id));
                  if (copy) router.push(routes.invitation(copy.id));
                }}
              >
                <Files className="size-4" />
                {t("invitations.duplicate")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setConfirmDelete(true)} className="text-destructive">
                <Trash2 className="size-4" />
                {t("invitations.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {inv.templateId ? <QuickEditor inv={inv} /> : <DesignEditor inv={inv} />}

      {/* sharing is the last step of the design: one button under it, the options in a sheet */}
      <div className="shrink-0 bg-background px-4 pt-2 pb-3">
        <Button variant="sun" className="h-12 w-full text-base md:mx-auto md:flex md:w-auto md:px-10" onClick={() => setSharing(true)}>
          <Send />
          {t("inv.shareCta")}
        </Button>
      </div>

      <Sheet open={sharing} onOpenChange={setSharing}>
        <SheetContent side="bottom" className="max-h-[88dvh] overflow-y-auto rounded-t-[28px]">
          <SheetTitle className="px-4 pt-5 md:px-8">{t("inv.shareCta")}</SheetTitle>
          <SharePanel inv={inv} />
        </SheetContent>
      </Sheet>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("invitations.delete")}</DialogTitle>
            <DialogDescription>{t("invitations.deleteConfirm")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="destructive"
              pending={pending}
              onClick={() => run(() => deleteInvitation(inv.id), { onSuccess: () => router.replace(routes.invitations) })}
            >
              {t("invitations.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
