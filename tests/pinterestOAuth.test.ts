import assert from "node:assert/strict";
import test from "node:test";
import { signPinterestOAuthState, verifyPinterestOAuthState } from "../lib/pinterest/oauth";
const secret = "test-only-independent-oauth-signing-secret";
const value = { state: "random-state", userId: "owner", expiresAt: 2000 };
const cookie = signPinterestOAuthState(value, secret);
const input = { cookie, secret, userId: "owner", state: value.state, now: 1000 };

test("Pinterest OAuth cookie is signed, expiring and bound to the initiating signed-in user", () => {
  assert.deepEqual(verifyPinterestOAuthState(input), value);
  for (const change of [
    { userId: "other" }, { userId: "" }, { state: "wrong" }, { now: 2000 },
    { secret: "other-secret" }, { cookie: `${cookie}.extra` },
    { cookie: Buffer.from(JSON.stringify(value)).toString("base64url") },
    { cookie: signPinterestOAuthState({ ...value, expiresAt: Number.NaN }, secret) },
    { cookie: `${Buffer.from(JSON.stringify({ ...value, userId: "victim" })).toString("base64url")}.${cookie.split(".")[1]}` }
  ]) assert.throws(() => verifyPinterestOAuthState({ ...input, ...change }), /Pinterest OAuth/);
});
