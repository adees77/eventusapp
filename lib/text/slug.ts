/**
 * Latin slugs for links. Vendor slugs made from a Cyrillic name («зушты-01e4») turned into %D0%B7… in
 * addresses, and the profile page looked the encoded string up and found nothing. Links now use the
 * transliterated form («zushty-01e4»); the profile accepts both.
 */
const MAP: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  // Kyrgyz and Kazakh letters
  ң: "ng", ө: "o", ү: "u", ә: "a", ғ: "g", қ: "k", ұ: "u", һ: "h", і: "i",
  // Uzbek Latin apostrophe letters stay as they are; o' / g' lose the apostrophe
  "'": "", "ʻ": "", "ʼ": "", "`": "",
};

export function latinSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .split("")
      .map((ch) => MAP[ch] ?? ch)
      .join("")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "vendor"
  );
}

/** A path segment as typed or encoded: «%D0%B7…» → «з…» */
export function decodeSegment(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Whether a vendor slug answers a link segment (old Cyrillic, encoded, or latin) */
export function slugMatches(vendorSlug: string, segment: string): boolean {
  const s = decodeSegment(segment).toLowerCase();
  return vendorSlug === s || latinSlug(vendorSlug) === latinSlug(s);
}
