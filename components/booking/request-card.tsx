"use client";

/**
 * A booking sent as a request, without online prepayment (live accounts until payment is switched on):
 * the vendor confirms or declines it, the client may cancel, payment is agreed directly.
 * Replaces the escrow DealCard for such bookings.
 */
import { CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setBookingStatus } from "@/lib/data/actions";
import type { Booking } from "@/lib/data/types";
import { useAction } from "@/lib/data/use-action";
import { useVendor } from "@/lib/data/views/vendor";
import { useI18n } from "@/lib/i18n";
import { useActor } from "@/lib/session";
import { cn } from "@/lib/utils";

/** A request booking: no prepayment was taken and none is pending online */
export const isRequestBooking = (b: Booking) => !b.escrow && (!!b.requestedAt || b.status === "confirmed" || b.status === "completed");

export function RequestCard({ booking, className }: { booking: Booking; className?: string }) {
  const { t } = useI18n();
  const actor = useActor();
  const vendorOwner = useVendor(booking.vendorId)?.ownerId;
  const { run, isPending } = useAction();
  const party = actor.id === booking.clientId ? "client" : actor.id === vendorOwner ? "vendor" : null;

  const text =
    booking.status === "pending"
      ? t(party === "vendor" ? "booking.req.pendingVendor" : "booking.req.pendingClient")
      : booking.status === "cancelled"
        ? t("booking.req.cancelled")
        : t(party === "vendor" ? "booking.req.confirmedVendor" : "booking.req.confirmed");

  return (
    <section className={cn("rounded-2xl bg-card p-4", className)} aria-label={t("booking.req.title")}>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
          <CalendarCheck className="size-4" strokeWidth={1.5} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium">{t("booking.req.title")}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{text}</p>
        </div>
      </div>
      {booking.status === "pending" && party === "vendor" && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            className="h-10"
            pending={isPending("confirm")}
            onClick={() => run(() => setBookingStatus(booking.id, "confirmed"), { key: "confirm", success: t("booking.req.confirmedToast") })}
          >
            {t("booking.req.confirm")}
          </Button>
          <Button
            variant="outline"
            className="h-10"
            pending={isPending("decline")}
            onClick={() => run(() => setBookingStatus(booking.id, "cancelled"), { key: "decline", success: t("booking.req.declinedToast") })}
          >
            {t("booking.req.decline")}
          </Button>
        </div>
      )}
      {booking.status === "pending" && party === "client" && (
        <Button
          variant="ghost"
          className="mt-3 h-9 w-full text-muted-foreground"
          pending={isPending("cancel")}
          onClick={() => run(() => setBookingStatus(booking.id, "cancelled"), { key: "cancel" })}
        >
          {t("booking.req.cancel")}
        </Button>
      )}
    </section>
  );
}
