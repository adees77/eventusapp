/**
 * A random token that stays on this device: a personal invitation link remembers the devices that opened
 * it (the server keeps only a hash), so a forwarded link does not open on someone else's phone.
 */
const KEY = "eventus-device";

export function deviceToken(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    let t = localStorage.getItem(KEY);
    if (!t) {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      t = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(KEY, t);
    }
    return t;
  } catch {
    return undefined; // storage blocked (private mode): the server lets such a device through only while the link is unclaimed
  }
}
