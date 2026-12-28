"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { setUserBlocked } from "@/lib/data/actions";
import type { Vendor } from "@/lib/data/types";
import { useAction } from "@/lib/data/use-action";
import { useUser } from "@/lib/data/views/users";
import { useI18n } from "@/lib/i18n";

export function VendorBlockDialog({ vendor, onClose }: { vendor: Vendor | null; onClose: () => void }) {
  const { t } = useI18n();
  const { run, pending } = useAction();
  const blocked = !!useUser(vendor?.ownerId)?.blocked;
  const action = t(blocked ? "acab.unblockAccount" : "acab.blockAccount");

  return (
    <Dialog open={!!vendor} onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{action}</DialogTitle>
          <DialogDescription>
            {t(blocked ? "acab.unblockVendorHint" : "acab.blockVendorHint", { name: vendor?.name ?? "" })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            variant={blocked ? "default" : "destructive"}
            pending={pending}
            onClick={() => {
              if (vendor) void run(() => setUserBlocked(vendor.ownerId, !blocked), {
                success: t(blocked ? "acab.unblocked" : "acab.blocked"),
                onSuccess: onClose,
              });
            }}
          >
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
