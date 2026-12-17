"use client";

import { MapPin } from "lucide-react";
import { Field, inputClass } from "@/components/panel";
import type { Invitation } from "@/lib/data/types";
import { useVenueNames } from "@/lib/data/views/client";
import { useI18n } from "@/lib/i18n";
import { mapSearch } from "@/lib/invitations/maps";

/**
 * Where the celebration is: the venue (halls from the catalog are suggested), the address and a map
 * point. A pasted 2GIS or Yandex Maps link becomes the guests' «How to get there» button; without one
 * the guests get a search in both apps.
 */
export function PlaceFields({ inv, set }: { inv: Invitation; set: (patch: Partial<Invitation>) => void }) {
  const { t } = useI18n();
  const venues = useVenueNames();
  const query = [inv.venue, inv.address].filter(Boolean).join(", ");
  return (
    <>
      <Field label={t("invitations.fields.venue")}>
        <input
          value={inv.venue}
          onChange={(e) => set({ venue: e.target.value })}
          className={inputClass}
          maxLength={80}
          placeholder="Ресторан «Асман»"
          list="inv-venues"
        />
        <datalist id="inv-venues">
          {venues.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      </Field>
      <Field label={t("invitations.fields.address")}>
        <input value={inv.address} onChange={(e) => set({ address: e.target.value })} className={inputClass} maxLength={120} />
      </Field>
      <Field label={t("inv.mapPoint")}>
        <input
          value={inv.design.mapUrl ?? ""}
          onChange={(e) => set({ design: { ...inv.design, mapUrl: e.target.value.trim().slice(0, 300) || undefined } })}
          className={inputClass}
          inputMode="url"
          placeholder="https://2gis.kg/…"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {(["2gis", "yandex"] as const).map((app) => (
            <a
              key={app}
              href={mapSearch(app, query || "Бишкек")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground/[0.045] px-3 text-xs hover:bg-foreground/[0.08]"
            >
              <MapPin className="size-3.5" />
              {t(app === "2gis" ? "inv.find2gis" : "inv.findYandex")}
            </a>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">{t("inv.mapPointHint")}</p>
      </Field>
    </>
  );
}
