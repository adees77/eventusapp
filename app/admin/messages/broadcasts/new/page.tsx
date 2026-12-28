"use client";

import { ArrowLeft, ArrowUp, ImagePlus, Plus, Users, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BroadcastAudience } from "@/components/admin/broadcast-audience";
import { PageHeader } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { adminBroadcastRequest, BROADCAST_PHOTO_LENGTH_MAX, BROADCAST_PHOTOS_MAX } from "@/lib/admin/broadcasts";
import { useT } from "@/lib/i18n";
import { readPhoto } from "@/lib/photos";
import { routes } from "@/lib/routes";

const FIELD_ROW = "flex min-h-12 items-center rounded-2xl border border-border";

export default function NewBroadcastPage() {
  const t = useT();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const message = useRef<HTMLTextAreaElement>(null);
  const requestId = useRef<string | null>(null);
  const [people, setPeople] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [audience, setAudience] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState(false);
  const [adding, setAdding] = useState(false);
  const ready = !!text.trim() && people.length > 0 && !adding;

  useEffect(() => {
    const field = message.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 144)}px`;
  }, [text]);

  async function addPhotos(files: FileList | null) {
    if (!files?.length || adding) return;
    setAdding(true);
    try {
      const remaining = BROADCAST_PHOTOS_MAX - photos.length;
      const selected = await Promise.all([...files].slice(0, remaining).map((image) => readPhoto(image, 800)));
      if (selected.some((image) => image.length > BROADCAST_PHOTO_LENGTH_MAX)) throw new Error("Image too large");
      setPhotos((previous) => [...previous, ...selected].slice(0, BROADCAST_PHOTOS_MAX));
    } catch {
      toast.error(t("broadcast.photoError"));
    } finally {
      setAdding(false);
    }
  }

  async function send() {
    if (!ready || sending) return;
    setSending(true);
    try {
      const id = requestId.current ??= crypto.randomUUID();
      const { count } = await adminBroadcastRequest<{ count: number }>("", {
        action: "send", id, recipients: people, text, photos,
      });
      if (!count) {
        setConfirm(false);
        toast.error(t("broadcast.emptyAudience"));
        return;
      }
      toast.success(t("broadcast.sent", { n: count }));
      router.replace(routes.adminBroadcast(id));
    } catch {
      toast.error(t("broadcast.error"));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[min(72dvh,650px)] max-w-4xl flex-col gap-5">
      <Link href={routes.adminMessages} className="inline-flex w-fit items-center gap-2 rounded-full text-sm text-text-secondary hover:text-foreground">
        <ArrowLeft className="size-4" />{t("acab.messages")}
      </Link>
      <PageHeader title={t("broadcast.new")} />
      <div className={`${FIELD_ROW} gap-3 px-3`}>
        <Users className="size-4 shrink-0 text-primary" />
        <button type="button" onClick={() => setAudience(true)} className="flex-1 py-2.5 text-left text-sm font-medium hover:text-primary">
          {people.length ? t("broadcast.selected", { n: people.length }) : t("broadcast.choose")}
        </button>
      </div>

      <div className="flex flex-1 items-center justify-center rounded-3xl border border-border bg-cream p-6 text-center text-sm text-text-secondary">
        {text.trim()
          ? <p className="ml-auto max-w-[85%] self-end rounded-3xl rounded-br-lg bg-ink px-4 py-3 text-left break-words whitespace-pre-wrap text-white">{text}</p>
          : <p className="max-w-sm">{t("broadcast.composerHint")}</p>}
      </div>

      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {photos.map((photo, index) => (
            <li key={index} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt={t("broadcast.image", { n: index + 1 })} className="size-16 rounded-xl bg-muted object-cover" />
              <button type="button" onClick={() => setPhotos((value) => value.filter((_, i) => i !== index))}
                aria-label={t("broadcast.removePhoto", { n: index + 1 })} className="absolute right-0.5 top-0.5 grid size-6 place-items-center rounded-full bg-ink text-white">
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input hidden ref={file} type="file" accept="image/*" multiple onChange={(e) => {
        void addPhotos(e.target.files);
        e.target.value = "";
      }} />
      <form onSubmit={(e) => { e.preventDefault(); if (ready) setConfirm(true); }}
        className={`${FIELD_ROW} gap-1 px-1 focus-within:border-primary/50`}>
        <Popover open={menu} onOpenChange={setMenu}>
          <PopoverTrigger render={<Button type="button" size="icon" variant="ghost" className="size-10 shrink-0 text-primary" aria-label={t("broadcast.actions")} />}>
            <Plus className="size-5" />
          </PopoverTrigger>
          <PopoverContent align="start" side="top" className="grid w-64 gap-1 p-2">
            <Button type="button" variant="ghost" className="justify-start" onClick={() => { setMenu(false); setAudience(true); }}>
              <Users />{t("broadcast.choose")}
            </Button>
            <Button type="button" variant="ghost" className="justify-start" disabled={adding || photos.length >= BROADCAST_PHOTOS_MAX}
              onClick={() => { setMenu(false); file.current?.click(); }}>
              <ImagePlus />{t("broadcast.attach")}
            </Button>
            <Button type="button" variant="ghost" className="justify-start" onClick={() => {
              setText(t("broadcast.updateCopy")); setMenu(false);
            }}>{t("broadcast.updateTemplate")}</Button>
            <Button type="button" variant="ghost" className="justify-start" onClick={() => {
              setText(t("broadcast.reinstallCopy")); setMenu(false);
            }}>{t("broadcast.reinstallTemplate")}</Button>
          </PopoverContent>
        </Popover>
        <textarea ref={message} value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={4000}
          aria-label={t("broadcast.write")} placeholder={t("broadcast.write")}
          className="block min-w-0 flex-1 resize-none bg-transparent px-1 py-2.5 text-base leading-6 outline-none placeholder:text-sm placeholder:text-muted-foreground" />
        <Button type="submit" size="icon" disabled={!ready} className="size-10 shrink-0" aria-label={t("chat.send")}><ArrowUp /></Button>
      </form>

      <BroadcastAudience open={audience} onOpenChange={setAudience} onSelect={setPeople} />
      <Dialog open={confirm} onOpenChange={(open) => { if (!sending) setConfirm(open); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("broadcast.confirm", { n: people.length })}</DialogTitle>
            <DialogDescription>{t("broadcast.confirmHint")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={sending} onClick={() => setConfirm(false)}>{t("common.cancel")}</Button>
            <Button type="button" variant="sun" pending={sending} onClick={() => void send()}>{t("chat.send")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
