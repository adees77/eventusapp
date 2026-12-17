/**
 * Safety check of an uploaded file before it leaves the browser (the server repeats it in
 * attach_document_file → _file_threat, which is the real gate). The content must be the declared type,
 * and active content that has no place in a scan is refused: PDF JavaScript, launch actions, embedded
 * files; scripts, executables or archives glued to a picture. A structural filter, not a signature antivirus.
 */
export class FileThreatError extends Error {
  constructor(public reason: FileThreat) {
    super(`file threat: ${reason}`);
  }
}

export type FileThreat = "type" | "executable" | "active-content" | "payload" | "archive";

const PDF_MARKERS = ["/JavaScript", "/JS ", "/JS(", "/JS<", "/Launch", "/EmbeddedFile", "/RichMedia", "/XFA", "/SubmitForm", "/ImportData"];
const IMAGE_MARKERS = ["<script", "<?php", "<%@", "#!/bin/"];

const enc = new TextEncoder();
function indexOf(hay: Uint8Array, needle: Uint8Array, limit = hay.length): number {
  const end = Math.min(limit, hay.length) - needle.length;
  outer: for (let i = 0; i <= end; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}
const starts = (b: Uint8Array, bytes: number[], at = 0) => bytes.every((x, i) => b[at + i] === x);

/** null — the file looks clean */
export function threatOf(mime: string, b: Uint8Array): FileThreat | null {
  if (mime === "application/pdf" && indexOf(b, enc.encode("%PDF-"), 1024) < 0) return "type";
  if (mime === "image/jpeg" && !starts(b, [0xff, 0xd8, 0xff])) return "type";
  if (mime === "image/png" && !starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "type";
  if (mime === "image/webp" && !(starts(b, [0x52, 0x49, 0x46, 0x46]) && starts(b, [0x57, 0x45, 0x42, 0x50], 8))) return "type";
  if (starts(b, [0x4d, 0x5a]) || starts(b, [0x7f, 0x45, 0x4c, 0x46])) return "executable";
  if (mime === "application/pdf" && PDF_MARKERS.some((m) => indexOf(b, enc.encode(m)) >= 0)) return "active-content";
  if (mime.startsWith("image/")) {
    if (IMAGE_MARKERS.some((m) => indexOf(b, enc.encode(m)) >= 0)) return "payload";
    if (indexOf(b, new Uint8Array([0x50, 0x4b, 0x03, 0x04])) >= 0) return "archive";
  }
  return null;
}

export async function assertSafeFile(file: File): Promise<void> {
  const threat = threatOf(file.type, new Uint8Array(await file.arrayBuffer()));
  if (threat) throw new FileThreatError(threat);
}
