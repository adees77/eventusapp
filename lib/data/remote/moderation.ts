"use client";

/**
 * Moderation data on the server (Supabase) for live mode: platform settings (read by everyone),
 * a vendor's verification documents and request, complaints. Mappers are shared with the admin
 * panel's pull (remote/admin.ts).
 */
import type { Json } from "@/lib/supabase/database.types";
import { supabase } from "@/lib/supabase/client";
import { DEFAULT_SETTINGS } from "../seed/moderation";
import { useDataStore } from "../store";
import type { Complaint, ComplaintReason, ComplaintTarget, DocKind, PlatformSettings, Review, Transaction, VendorDocument } from "../types";
import { ltext } from "./catalog";
import { FileThreatError, type FileThreat } from "@/lib/files/scan";

type Row = Record<string, unknown>;
const DEFAULTS = DEFAULT_SETTINGS(5);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const opt = (v: unknown) => (typeof v === "string" && v ? v : undefined);

export const settingsFromRow = (s: Row | null | undefined): PlatformSettings =>
  !s
    ? DEFAULTS
    : {
        feePercent: Number(s.fee_percent ?? DEFAULTS.feePercent),
        defaultPrepayPercent: Number(s.default_prepay_percent ?? DEFAULTS.defaultPrepayPercent),
        autoReleaseDays: Number(s.auto_release_days ?? DEFAULTS.autoReleaseDays),
        requiredDocs: Array.isArray(s.required_docs) ? (s.required_docs as DocKind[]) : DEFAULTS.requiredDocs,
        autoHideComplaints: Number(s.auto_hide_complaints ?? DEFAULTS.autoHideComplaints),
        lowRatingThreshold: Number(s.low_rating_threshold ?? DEFAULTS.lowRatingThreshold),
        notifyOnComplaint: s.notify_on_complaint !== false,
        hideUnverified: s.hide_unverified === true,
        supportPhone: str(s.support_phone),
        supportEmail: str(s.support_email),
        hidePrices: s.hide_prices !== false,
        vendorChatRequiresPayment: s.vendor_chat_requires_payment === true,
        feeMode: s.fee_mode === "percent" ? "percent" : "fixed",
        categoryFees: s.category_fees && typeof s.category_fees === "object" ? (s.category_fees as Record<string, number>) : {},
      };

export const documentFromRow = (d: Row): VendorDocument => ({
  id: str(d.id),
  vendorId: str(d.vendor_id),
  kind: d.kind as DocKind,
  fileName: str(d.file_name),
  status: d.status as VendorDocument["status"],
  note: opt(d.note),
  uploadedAt: str(d.uploaded_at),
  reviewedAt: opt(d.reviewed_at),
  ...(opt(d.storage_path) && { hasFile: true }),
});

export const DOC_MIME = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const DOC_MAX_BYTES = 5 * 1024 * 1024;

const toBase64 = async (file: File) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

export const complaintFromRow = (c: Row): Complaint => ({
  id: str(c.id),
  authorId: str(c.author_id),
  target: c.target as ComplaintTarget,
  targetId: str(c.target_id),
  vendorId: str(c.vendor_id),
  reason: c.reason as ComplaintReason,
  text: opt(c.text),
  status: c.status as Complaint["status"],
  resolution: opt(c.resolution) as Complaint["resolution"],
  createdAt: str(c.created_at),
  resolvedAt: opt(c.resolved_at),
});

export const reviewFromRow = (r: Row): Review => ({
  id: str(r.id),
  vendorId: str(r.vendor_id),
  author: str(r.author),
  rating: Number(r.rating) || 0,
  text: ltext(r.text as Json),
  date: str(r.date),
  bookingId: opt(r.booking_id),
  authorId: opt(r.author_id),
  ...(opt(r.reply_text) && { reply: { text: str(r.reply_text), date: str(r.reply_date) } }),
  ...(r.hidden === true && { hidden: true }),
});

export const transactionFromRow = (t: Row): Transaction => ({
  id: str(t.id),
  kind: t.kind as Transaction["kind"],
  amount: Number(t.amount) || 0,
  bookingId: opt(t.booking_id),
  vendorId: opt(t.vendor_id),
  clientId: opt(t.client_id),
  note: opt(t.note),
  createdAt: str(t.created_at),
});

// ── Everyone: settings ────────────────────────────────────────

export async function pullSettings(): Promise<void> {
  const { data, error } = await supabase().from("platform_settings").select("*").limit(1).maybeSingle();
  if (error || !data) return;
  const settings = settingsFromRow(data as Row);
  useDataStore.getState().update((d) => ({ ...d, settings: { ...d.settings, ...settings } }));
}

// ── The vendor: documents and the verification request ────────

export async function pullMyDocuments(vendorId: string): Promise<void> {
  const { data, error } = await supabase().from("vendor_documents").select("*").eq("vendor_id", vendorId);
  if (error) return;
  const docs = (data ?? []).map((d) => documentFromRow(d as Row));
  useDataStore.getState().update((d) => ({ ...d, documents: [...d.documents.filter((x) => x.vendorId !== vendorId), ...docs] }));
}

export async function uploadDocumentOnServer(vendorId: string, kind: DocKind, fileName: string, file?: File) {
  const db = supabase();
  // re-uploading a kind replaces the previous file
  const { error: e1 } = await db.from("vendor_documents").delete().eq("vendor_id", vendorId).eq("kind", kind).neq("status", "approved");
  if (e1) throw new Error(`document: ${e1.message}`);
  const { data, error } = await db.from("vendor_documents").insert({ vendor_id: vendorId, kind, file_name: fileName }).select("id").single();
  if (error) throw new Error(`document: ${error.message}`);
  if (file) {
    const { error: e2 } = await db.rpc("attach_document_file" as never, { p_doc: data.id, p_mime: file.type, p_data: await toBase64(file) } as never);
    if (e2) {
      // no file, no document: the vendor tries again
      await db.from("vendor_documents").delete().eq("id", data.id);
      const msg = (e2 as { message: string }).message;
      const threat = /file threat: ([\w-]+)/.exec(msg)?.[1];
      if (threat) throw new FileThreatError(threat as FileThreat);
      throw new Error(`document file: ${msg}`);
    }
  }
  await pullMyDocuments(vendorId);
}

export async function removeDocumentOnServer(vendorId: string, docId: string) {
  const { error } = await supabase().from("vendor_documents").delete().eq("id", docId);
  if (error) throw new Error(`document: ${error.message}`);
  await pullMyDocuments(vendorId);
}

export async function requestVerificationOnServer(vendorId: string) {
  const { error } = await supabase().rpc("request_verification", { p_vendor: vendorId });
  if (error) throw new Error(`verification: ${error.message}`);
}

// ── Everyone signed in: complaints ────────────────────────────

/** false — this person already has an open report on the same thing */
export async function reportOnServer(me: string, target: ComplaintTarget, targetId: string, reason: ComplaintReason, text?: string): Promise<boolean> {
  const { error } = await supabase().from("complaints").insert({ author_id: me, target, target_id: targetId, reason, text: text ?? null });
  if (error?.code === "23505") return false;
  if (error) throw new Error(`complaint: ${error.message}`);
  return true;
}
