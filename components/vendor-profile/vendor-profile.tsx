"use client";

import { ArrowLeft, BarChart3, Ban, Flag, ImagePlus, Link2, MessageCircle, MoreHorizontal, Pencil, Share2, Sparkles, Star } from "lucide-react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { VendorBlockDialog } from "@/components/admin/vendor-block-dialog";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { Monogram, VerifiedSeal } from "@/components/vendor/badges";
import { PostDialog } from "@/components/feed/post-dialog";
import { ReportForm } from "@/components/feed/report-form";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ensureConversation, trackView, updateVendor } from "@/lib/data/actions";
import { readPhoto } from "@/lib/photos";
import { decodeSegment } from "@/lib/text/slug";
import { specFacts } from "@/lib/data/specs";
import { can } from "@/lib/data/policies";
import { useVendorReviews } from "@/lib/data/views/feed";
import { useVendorProfile } from "@/lib/data/views/vendor";
import { useCategories, usePricesHidden } from "@/lib/data/views/catalog";
import { CreateMenu } from "@/components/layout/create-menu";
import { DetailsTab } from "@/components/vendor-profile/details-tab";
import { PostsTab } from "@/components/vendor-profile/posts-tab";
import { ReviewsTab } from "@/components/vendor-profile/reviews-tab";
import { ServicesTab } from "@/components/vendor-profile/services-tab";
import type { Offer } from "@/lib/data/types";
import { useI18n } from "@/lib/i18n";
import { usePlanner } from "@/lib/planner";
import { useActor } from "@/lib/session";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { background, useAction } from "@/lib/data/use-action";

const TABS = ["posts", "details", "services", "reviews"] as const;
const TAB_LABEL = {
  posts: "profile.tabPosts",
  details: "profile.tabDetails",
  services: "profile.tabServices",
  reviews: "profile.tabReviews",
} as const;

/**
 * The public vendor profile. `panel`: opened from the admin panel (its own host, no client actions).
 * One way to a deal for clients: «Написать» opens the chat, where the vendor's AI assistant answers,
 * names prices and puts the booking card right into the conversation.
 */
export function VendorProfile({ slug: rawSlug, panel = false }: { slug: string; panel?: boolean }) {
  const slug = decodeSegment(rawSlug);
  const { t, tn, l, num, date: fmtDate } = useI18n();
  const router = useRouter();
  const { run } = useAction();
  const actor = useActor();
  const planner = usePlanner();
  const date = planner.date;

  const { vendor, offers, posts, orders, blocked } = useVendorProfile(slug, actor.id, panel);
  const categories = useCategories();
  const reviews = useVendorReviews(vendor?.id);
  const hiddenSetting = usePricesHidden();
  const params = useSearchParams();
  const tab = TABS.find((k) => k === params.get("tab")) ?? "posts";
  const setTab = (k: (typeof TABS)[number]) =>
    router.replace(panel ? `${routes.adminVendor(slug)}${k === "posts" ? "" : `?tab=${k}`}` : routes.vendor(slug, k), { scroll: false });
  const bannerRef = useRef<HTMLInputElement>(null);
  const [openPost, setOpenPost] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [blocking, setBlocking] = useState(false);

  const tracked = useRef<string | null>(null);
  useEffect(() => {
    if (vendor && !blocked && !panel && tracked.current !== vendor.id && actor.id !== vendor.ownerId) {
      tracked.current = vendor.id;
      background(() => trackView(vendor.id));
    }
  }, [vendor, actor.id, blocked, panel]);

  if (!vendor || !can.viewVendor(actor, vendor, blocked)) {
    return (
      <div className="mx-auto flex max-w-sm flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
        <p className="font-heading tracking-[-0.025em] text-2xl">{t("vendor.notFound")}</p>
        <LinkButton href={panel ? routes.adminVendors : routes.feed} variant="outline">
          {panel ? t("acab.backToVendors") : t("nav.catalog")}
        </LinkButton>
      </div>
    );
  }

  const isClient = actor.role === "client";
  // the vendor looking at their own page: same view as clients, plus owner controls
  const isOwner = actor.id === vendor.ownerId;
  // prices stay hidden from clients: they ask in the chat, where the vendor's AI assistant answers
  const pricesHidden = hiddenSetting && !isOwner && actor.role !== "admin" && !panel;
  const iconBtn = "size-10 px-0";

  /** Booking goes through the chat: the assistant confirms the date and details and sends the booking card */
  const book = (offer: Offer) =>
    void write(
      date
        ? t("vendor.bookDraftDate", { title: l(offer.title), date: fmtDate(date, "d MMMM") })
        : t("vendor.bookDraft", { title: l(offer.title) }),
    );

  async function write(draft?: string) {
    if (!isClient) return toast(t("vendor.onlyClients"));
    const id = await run(() => ensureConversation(vendor!.id));
    if (id) router.push(routes.chat(id, { draft }));
  }
  /** «Узнать цену»: the chat opens with the question already typed */
  const askPrice = (offer?: Offer) =>
    void write(offer ? t("vendor.askPriceOffer", { title: l(offer.title) }) : t("vendor.askPriceDraft"));

  const shortLink = () => `${location.origin}${routes.vendorShort(vendor!.slug)}`;
  function copyLink() {
    void navigator.clipboard?.writeText(shortLink()).catch(() => {});
    toast.success(t("feed.copied"));
  }
  /** The system share sheet on phones; the short link copied elsewhere */
  function share() {
    const url = shortLink();
    if (typeof navigator.share === "function") {
      navigator.share({ title: vendor!.name, url }).catch(() => {});
      return;
    }
    copyLink();
  }

  async function onBanner(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    try {
      const banner = await readPhoto(file, 1600);
      void run(() => updateVendor(vendor!.id, { banner }), { success: t("profile.bannerSaved") });
    } catch {
      toast.error(t("vsetup.photoError"));
    }
  }

  const moreMenu = (owner: boolean) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className={iconBtn} aria-label={t("common.more")} title={t("common.more")} />}>
        <MoreHorizontal strokeWidth={1.75} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-2xl p-1.5">
        <DropdownMenuItem onClick={share} className="h-10 rounded-xl px-3">
          <Share2 className="size-4" />
          {t("feed.share")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={copyLink} className="h-10 rounded-xl px-3">
          <Link2 className="size-4" />
          {t("feed.copyLink")}
        </DropdownMenuItem>
        {owner && (
          <DropdownMenuItem onClick={() => bannerRef.current?.click()} className="h-10 rounded-xl px-3">
            <ImagePlus className="size-4" />
            {t("profile.changeBanner")}
          </DropdownMenuItem>
        )}
        {!owner && (
          <DropdownMenuItem onClick={() => setTab("reviews")} className="h-10 rounded-xl px-3">
            <MessageCircle className="size-4" />
            {t("reviews.title")}
          </DropdownMenuItem>
        )}
        {panel && (
          <DropdownMenuItem onClick={() => setBlocking(true)} className={cn("h-10 rounded-xl px-3", !blocked && "text-destructive")}>
            <Ban className="size-4" />
            {t(blocked ? "acab.unblockAccount" : "acab.blockAccount")}
          </DropdownMenuItem>
        )}
        {!owner && actor.role !== "admin" && !panel && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => (isClient ? setReporting(true) : toast(t("vendor.onlyClients")))}
              className="h-10 rounded-xl px-3 text-destructive"
            >
              <Flag className="size-4" />
              {t("mod.report")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const actions = () =>
    panel ? (
      moreMenu(false)
    ) : isOwner ? (
      <>
        <LinkButton href={routes.vendorProfile} variant="outline" className="h-10 px-4">
          <Pencil strokeWidth={1.75} />
          {t("owner.editProfile")}
        </LinkButton>
        <LinkButton href={routes.vendorHome} variant="outline" className={iconBtn} aria-label={t("owner.stats")} title={t("owner.stats")}>
          <BarChart3 strokeWidth={1.75} />
        </LinkButton>
        {moreMenu(true)}
      </>
    ) : (
      <>
        <Button variant="sun" className="h-10 px-4 sm:px-5" onClick={() => void write()}>
          <Sparkles strokeWidth={1.75} />
          {t("vendor.chatAndBook")}
        </Button>
        {moreMenu(false)}
      </>
    );

  return (
    <div className="pb-28 lg:pb-16">
      <div className="container-app pt-4 md:pt-8">
        {panel && (
          <LinkButton href={routes.adminVendors} variant="ghost" className="mb-4 h-9 px-3">
            <ArrowLeft className="size-4" />
            {t("acab.backToVendors")}
          </LinkButton>
        )}
        {!isOwner && !panel && (
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-4 flex size-9 items-center justify-center rounded-full text-text-secondary hover:bg-muted"
          aria-label={t("common.back")}
        >
          <ArrowLeft className="size-4" />
        </button>
        )}
        {isOwner && <p className="-mt-2 mb-4 text-xs text-muted-foreground">{t("owner.banner")}</p>}

        {/* Profile header: the avatar sits inside the cover; name, numbers and actions below */}
        <header>
          <div className="relative h-44 overflow-hidden rounded-[28px] surface-ink md:h-64">
            {vendor.banner && (
              <Image
                src={vendor.banner}
                alt=""
                fill
                loading="eager"
                sizes="(min-width: 1280px) 1232px, 100vw"
                className="object-cover"
              />
            )}
            <span className="absolute inset-0 bg-gradient-to-t from-ink/60 via-ink/10 to-transparent" aria-hidden />
            {isOwner && !panel && (
              <>
                <button
                  type="button"
                  onClick={() => bannerRef.current?.click()}
                  className="absolute top-3 right-3 flex h-9 items-center gap-1.5 rounded-full bg-black/35 px-3.5 text-xs text-white backdrop-blur-md transition-colors hover:bg-black/50"
                >
                  <ImagePlus className="size-4" strokeWidth={1.75} />
                  {t("profile.changeBanner")}
                </button>
                <input ref={bannerRef} type="file" accept="image/*" hidden onChange={(e) => void onBanner(e.target.files)} />
              </>
            )}
            <div className="absolute bottom-4 left-4 size-22 overflow-hidden rounded-full bg-muted ring-4 ring-white/85 md:bottom-6 md:left-6 md:size-32">
              {vendor.cover ? (
                <Image src={vendor.cover} alt="" fill loading="eager" sizes="128px" className="object-cover" />
              ) : (
                <Monogram name={vendor.name} className="size-full rounded-full text-3xl" />
              )}
            </div>
          </div>

          <div className="px-1 md:px-6">
            <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="display min-w-0 text-[28px] md:text-[40px]">{vendor.name}</h1>
                {vendor.verified && <VerifiedSeal withLabel className="shrink-0" />}
              </div>
              <div className="hidden flex-wrap justify-end gap-2 md:flex">{actions()}</div>
            </div>
            {/* numbers right under the name, one slim row like on Instagram */}
            <dl className="mt-3 flex w-fit max-w-full items-center rounded-2xl bg-card px-1 py-1.5 ring-1 ring-foreground/[0.07] sm:rounded-full sm:py-1">
              <Count value={num(posts.length)} label={tn("profile.postsN", posts.length)} onClick={() => setTab("posts")} />
              <Count value={num(orders)} label={tn("profile.ordersN", orders)} />
              <Count
                value={vendor.rating ? vendor.rating.toFixed(1) : "—"}
                label={t("profile.rating")}
                hideLabel
                icon={<Star className="size-3.5 fill-gold text-gold" strokeWidth={1.5} aria-hidden />}
              />
              <Count value={num(vendor.reviewsCount)} label={tn("profile.reviewsN", vendor.reviewsCount)} onClick={() => setTab("reviews")} />
            </dl>
            <div className="mt-5 flex flex-wrap gap-1.5 md:hidden">{actions()}</div>

            <div className="mt-7 md:mt-8">
              <div className="min-w-0">
                <p className="max-w-prose text-md leading-relaxed md:text-lg">{l(vendor.tagline)}</p>
                {l(vendor.description) && (
                  <p className="mt-2 line-clamp-3 max-w-prose text-sm leading-relaxed text-text-secondary">{l(vendor.description)}</p>
                )}
                {((vendor.extraCategories?.length ?? 0) > 0 || (vendor.customDirections?.length ?? 0) > 0) && (
                  <p className="mt-2 text-sm text-text-secondary">
                    {[...(vendor.extraCategories ?? []).map((c) => l(categories.find((x) => x.id === c)?.name) || c), ...(vendor.customDirections ?? [])].join(" · ")}
                  </p>
                )}
                {specFacts(vendor.category, vendor.specs, 3, { prices: !pricesHidden }).length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {specFacts(vendor.category, vendor.specs, 3, { prices: !pricesHidden }).map((f) => (
                      <button
                        key={l(f)}
                        type="button"
                        onClick={() => setTab("details")}
                        className="h-8 rounded-full bg-secondary px-3.5 text-sm text-primary transition-colors hover:bg-secondary/70"
                      >
                        {l(f)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {panel && blocked && (
          <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{t("acab.accountBlocked")}</p>
        )}
        {vendor.hidden && (
          <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-sm text-text-secondary">{t("vendor.hidden")}</p>
        )}

        <nav className="no-scrollbar mt-8 flex items-center justify-start gap-1 overflow-x-auto text-sm md:justify-center" aria-label={vendor.name}>
          {/* the owner's «+» (new post or service) sits right before the sections it fills */}
          {isOwner && !panel && <CreateMenu variant="tab" />}
          {TABS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              aria-pressed={tab === k}
              className={cn(
                "h-9 shrink-0 rounded-full px-4 transition-colors",
                tab === k ? "bg-ink text-white" : "text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground",
              )}
            >
              {t(TAB_LABEL[k])}
              {k === "reviews" && reviews.length > 0 && <span className={cn("ml-1.5 tabular-nums", tab === k ? "text-sun" : "text-muted-foreground")}>{reviews.length}</span>}
            </button>
          ))}
        </nav>
      </div>

      {tab === "posts" && <PostsTab posts={posts} onOpen={setOpenPost} />}

      {tab === "details" && <DetailsTab vendor={vendor} isOwner={isOwner} />}

      {tab === "reviews" && <ReviewsTab vendor={vendor} reviews={reviews} />}

      {tab === "services" && <ServicesTab vendor={vendor} offers={offers} isOwner={isOwner || panel} onBook={book} onAsk={askPrice} />}

      <PostDialog postId={openPost} order={posts.map((p) => p.id)} onOpenChange={(o) => !o && setOpenPost(null)} />
      {panel && <VendorBlockDialog vendor={blocking ? vendor : null} onClose={() => setBlocking(false)} />}

      <Dialog open={reporting} onOpenChange={setReporting}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("mod.reportTitle")}</DialogTitle>
          </DialogHeader>
          {reporting && <ReportForm target="vendor" targetId={vendor.id} onDone={() => setReporting(false)} />}
        </DialogContent>
      </Dialog>

      {/* Mobile: one way to a deal — the chat with the vendor (their AI assistant answers right away) */}
      {!isOwner && !panel && (
        <div className="bottom-above-tabbar fixed inset-x-3 z-30 mx-auto max-w-md lg:hidden">
          <Button variant="sun" className="h-12 w-full rounded-full text-base shadow-[0_8px_28px_rgb(13_26_47/0.18)]" onClick={() => void write()}>
            <Sparkles strokeWidth={1.75} />
            {t("vendor.chatAndBook")}
          </Button>
        </div>
      )}
    </div>
  );
}

function Count({
  value,
  label,
  icon,
  hideLabel,
  onClick,
}: {
  value: string;
  label: string;
  icon?: React.ReactNode;
  hideLabel?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick } : {})}
      title={label}
      className={cn(
        "relative flex min-w-0 flex-col items-center rounded-full px-3 text-sm whitespace-nowrap sm:h-7 sm:flex-row sm:gap-1",
        "[&:not(:first-child)]:before:absolute [&:not(:first-child)]:before:inset-y-1.5 [&:not(:first-child)]:before:left-0 [&:not(:first-child)]:before:w-px [&:not(:first-child)]:before:bg-foreground/[0.1]",
        onClick && "transition-colors hover:bg-foreground/[0.05]",
      )}
    >
      <dt className="sr-only">{label}</dt>
      <dd className="flex items-center gap-1 font-medium tabular-nums">
        {icon}
        {value}
      </dd>
      <span className={cn("text-[11px] leading-tight text-text-secondary sm:text-xs", hideLabel && "sm:hidden")} aria-hidden>
        {label}
      </span>
    </Tag>
  );
}
