#!/usr/bin/env node
/**
 * npm run admin:password — set the admin panel password (admin.eventusai.app).
 * Asks for the password twice (hidden), makes a scrypt hash (format of lib/admin/password.ts) and a fresh
 * session secret, and stores both in Vercel env for production: ADMIN_PANEL_PASSWORD_HASH, ADMIN_SESSION_SECRET.
 * The password itself is never printed, saved or sent anywhere. A new secret signs every admin session out.
 * Flags: --local also writes both to .env.local (for `next dev`); --print prints the values instead of Vercel.
 * Afterwards redeploy production (env changes apply to new deployments).
 */
import { randomBytes, scryptSync } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const MIN_LENGTH = 12;
const args = new Set(process.argv.slice(2));

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      if (s.startsWith(question)) rl.output.write(question);
    };
    rl.question(question, (answer) => {
      rl.output.write("\n");
      rl.close();
      resolve(answer);
    });
  });
}

function hash(password) {
  const N = 2 ** 15, r = 8, p = 1;
  const salt = randomBytes(16);
  const key = scryptSync(password.normalize("NFC"), salt, 32, { N, r, p, maxmem: 128 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

function setVercelEnv(name, value) {
  try {
    execFileSync("vercel", ["env", "rm", name, "production", "--yes"], { stdio: "ignore" });
  } catch {
    // not set yet
  }
  execFileSync("vercel", ["env", "add", name, "production", "--sensitive"], { input: value, stdio: ["pipe", "ignore", "inherit"] });
}

function setLocalEnv(values) {
  const file = ".env.local";
  let text = existsSync(file) ? readFileSync(file, "utf8") : "";
  for (const [name, value] of Object.entries(values)) {
    const line = `${name}='${value}'`;
    const re = new RegExp(`^${name}=.*$`, "m");
    text = re.test(text) ? text.replace(re, line) : `${text.replace(/\n?$/, "\n")}${line}\n`;
  }
  writeFileSync(file, text);
}

const password = await askHidden("Новый пароль админки: ");
if (password.length < MIN_LENGTH) {
  console.error(`Слишком короткий: нужно не меньше ${MIN_LENGTH} символов.`);
  process.exit(1);
}
if ((await askHidden("Ещё раз: ")) !== password) {
  console.error("Пароли не совпадают.");
  process.exit(1);
}

const values = { ADMIN_PANEL_PASSWORD_HASH: hash(password), ADMIN_SESSION_SECRET: randomBytes(32).toString("base64url") };

if (args.has("--print")) {
  for (const [k, v] of Object.entries(values)) console.log(`${k}=${v}`);
} else {
  for (const [k, v] of Object.entries(values)) setVercelEnv(k, v);
  console.log("Готово: пароль сохранён в Vercel (production). Нужен новый деплой, чтобы он заработал.");
}
if (args.has("--local")) {
  setLocalEnv(values);
  console.log("И в .env.local — перезапустите next dev.");
}
