import { createHmac, timingSafeEqual } from "node:crypto";

export const PINTEREST_OAUTH_TTL_SECONDS = 10 * 60;
export type PinterestOAuthState = { state: string; userId: string; expiresAt: number };

export function signPinterestOAuthState(value: PinterestOAuthState, secret: string) {
  const payload = Buffer.from(JSON.stringify(value)).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyPinterestOAuthState(input: { cookie: string; secret: string; userId: string; state: string; now?: number }): PinterestOAuthState {
  const [payload, signature, extra] = input.cookie.split(".");
  if (!payload || !signature || extra !== undefined || !/^[A-Za-z0-9_-]{43}$/.test(signature)) {
    throw new Error("Invalid Pinterest OAuth session.");
  }
  const expected = createHmac("sha256", input.secret).update(payload).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new Error("Invalid Pinterest OAuth session.");
  }
  let value: PinterestOAuthState;
  try { value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); }
  catch { throw new Error("Invalid Pinterest OAuth session."); }
  if (!value || !input.userId || !input.state || value.userId !== input.userId || value.state !== input.state ||
      !Number.isFinite(value.expiresAt) || value.expiresAt <= (input.now ?? Date.now() / 1000)) {
    throw new Error("Invalid or expired Pinterest OAuth session.");
  }
  return value;
}
