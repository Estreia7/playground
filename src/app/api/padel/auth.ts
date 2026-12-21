import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";

/* The organiser's password.

   Players' phones and emails live in the club, so everything that reads or
   changes it needs the organiser signed in. The public pages — the live screen
   and each player's invite link — have their own routes that send names only.

   The password comes from PADEL_ACCESS_PASSWORD on the server (.env.local,
   never committed: this repository is public). Without it nobody can sign in.
   A signed-in browser stays signed in for 60 days, so the organiser at the
   court isn't asked again every Sunday.

   The signing key is random, made on first use and kept next to the data
   (storage/padel/session.key, git-ignored). Deleting it signs everyone out. */

const COOKIE_NAME = "padel_session";
const TOKEN_DAYS = 60;
const KEY_FILE = path.join(/*turbopackIgnore: true*/ process.cwd(), "storage", "padel", "session.key");
const KEY_HOLDER = Symbol.for("playground.padel.key");

async function secret(): Promise<string> {
  const holder = globalThis as unknown as Record<symbol, Promise<string> | undefined>;
  holder[KEY_HOLDER] ??= (async () => {
    try {
      const key = (await fs.readFile(KEY_FILE, "utf-8")).trim();
      if (key.length >= 32) return key;
    } catch {
      // first run
    }
    const key = crypto.randomBytes(32).toString("base64url");
    await fs.mkdir(path.dirname(KEY_FILE), { recursive: true });
    await fs.writeFile(KEY_FILE, key, { encoding: "utf-8", mode: 0o600 });
    return key;
  })();
  return holder[KEY_HOLDER];
}

/** Whether a password is set on this server at all. */
export const passwordConfigured = () => !!process.env.PADEL_ACCESS_PASSWORD;

export function checkPassword(password: string): boolean {
  const expected = process.env.PADEL_ACCESS_PASSWORD;
  if (!expected) return false;
  const a = crypto.createHash("sha256").update(password).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

const sign = (payload: string, key: string) => crypto.createHmac("sha256", key).update(payload).digest("base64url");

/** Token is `<expiry>.<hmac>`; the signature covers the expiry. */
export async function createSessionToken(): Promise<string> {
  const payload = String(Date.now() + TOKEN_DAYS * 86400 * 1000);
  return payload + "." + sign(payload, await secret());
}

async function verify(token: string | null): Promise<boolean> {
  if (!token || !passwordConfigured()) return false;
  const dot = token.lastIndexOf(".");
  if (dot < 1) return false;
  const payload = token.slice(0, dot);
  const provided = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(payload, await secret()));
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) return false;
  const expires = Number(payload);
  return Number.isFinite(expires) && Date.now() < expires;
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

/** Server-side gate for every route that reads or changes the club. */
export function requireOrganiser(request: Request): Promise<boolean> {
  return verify(readCookie(request, COOKIE_NAME));
}

export function sessionCookie(token: string): string {
  return [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${TOKEN_DAYS * 86400}`,
    "HttpOnly",
    "SameSite=Lax",
    process.env.NODE_ENV === "production" ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export const clearCookie = () => `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

export const unauthorized = () => Response.json({ error: "unauthorized" }, { status: 401 });
