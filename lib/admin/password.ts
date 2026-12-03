import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Admin panel password, server only. Stored as `scrypt$N$r$p$<salt b64>$<hash b64>` in
 * ADMIN_PANEL_PASSWORD_HASH (made by `npm run admin:password`): slow to brute-force even if the
 * hash leaks, and the password itself is never in the code, the bundle or the repo.
 */
const scrypt = (pw: string, salt: Buffer, len: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scryptCb(pw, salt, len, opts, (err, key) => (err ? reject(err) : resolve(key))));

const PARAMS = { N: 2 ** 15, r: 8, p: 1 };
const MAX_MEM = 128 * 1024 * 1024;

export async function hashAdminPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize("NFC"), salt, 32, { ...PARAMS, maxmem: MAX_MEM });
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyAdminPassword(password: string, stored: string | undefined): Promise<boolean> {
  const parts = (stored ?? "").split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  const salt = Buffer.from(parts[4], "base64");
  const expected = Buffer.from(parts[5], "base64");
  if (!N || !r || !p || salt.length < 16 || expected.length < 32) return false;
  const given = await scrypt(password.normalize("NFC"), salt, expected.length, { N, r, p, maxmem: MAX_MEM });
  return timingSafeEqual(given, expected);
}
