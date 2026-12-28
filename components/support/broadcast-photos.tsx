"use client";

import { useEffect, useState } from "react";
import { adminBroadcastRequest } from "@/lib/admin/broadcasts";
import { readSupportPhotos } from "@/lib/data/remote/support";
import { useT } from "@/lib/i18n";

export function BroadcastImages({ photos }: { photos: string[] }) {
  const t = useT();
  if (!photos.length) return null;
  return (
    <div className="mb-2 grid max-w-100 grid-cols-1 gap-2 sm:grid-cols-2">
      {photos.map((src, index) => (
        // Uploaded chat attachments are already resized JPEGs, served only to their recipients.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={index} src={src} alt={t("broadcast.image", { n: index + 1 })} loading="lazy" className="max-h-60 w-full rounded-xl bg-muted object-contain" />
      ))}
    </div>
  );
}

export function BroadcastPhotos({ id, admin = false }: { id: string; admin?: boolean }) {
  const t = useT();
  const [photos, setPhotos] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const load = admin
      ? adminBroadcastRequest<{ photos: string[] }>(`?photos=${encodeURIComponent(id)}`).then((data) => data.photos)
      : readSupportPhotos(id);
    void load.then((result) => { if (active) setPhotos(result); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id, admin]);

  return failed ? <p className="mb-2 text-xs">{t("broadcast.error")}</p> : <BroadcastImages photos={photos} />;
}
