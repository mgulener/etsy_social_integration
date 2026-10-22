import assert from "node:assert/strict";
import test from "node:test";
import { getSessionSecret } from "../lib/auth/session";

test("session signing requires an independent secret, never the password or cron secret", () => {
  const previous = { ...process.env };
  try {
    delete process.env.SESSION_SECRET;
    process.env.ADMIN_PASSWORD = "test-admin-password";
    process.env.CRON_SECRET = "test-cron-secret";
    assert.throws(() => getSessionSecret(), /SESSION_SECRET/);
    process.env.SESSION_SECRET = "test-independent-secret-32-characters-minimum";
    assert.equal(getSessionSecret(), process.env.SESSION_SECRET);
  } finally { process.env = previous; }
});
