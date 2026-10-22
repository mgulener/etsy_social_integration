import assert from "node:assert/strict";
import test from "node:test";
import { createPinQueueRepository } from "../lib/repositories/pinQueueRepository";

test("Pinterest review and in-flight records cannot be cancelled, deleted or retried", async () => {
  const previousEnv = { ...process.env };
  const originalFetch = globalThis.fetch;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://pinterest-safety.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only";
  let row = { id: "queue-item", status: "processing", last_error: null as string | null };
  let updates = 0;
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    assert.equal(url.origin, "https://pinterest-safety.test");
    assert.equal(url.searchParams.get("id"), "eq.queue-item");
    const filter = url.searchParams.get("status") ?? "";
    assert.ok(filter, "Every mutation must have a state precondition");
    const matches = filter.startsWith("eq.") ? row.status === filter.slice(3)
      : filter.slice(4, -1).split(",").includes(row.status);
    if (matches) {
      updates++;
      if (request.method === "PATCH") Object.assign(row, await request.json());
    }
    return new Response(null, { status: 204 });
  };
  try {
    const queue = createPinQueueRepository();
    await queue.markNeedsReview(row.id, "Pin ID: receipt-1. Verify before retrying.", 1);
    assert.equal(row.status, "needs_review");
    assert.match(row.last_error ?? "", /receipt-1/);
    assert.equal(updates, 1);
    for (const status of ["processing", "needs_review"]) {
      row = { ...row, status };
      await queue.cancel(row.id);
      await queue.delete(row.id);
      await queue.retry(row.id);
      assert.equal(row.status, status);
      assert.equal(updates, 1);
    }
    row.status = "pending";
    await queue.cancel(row.id);
    assert.equal(row.status, "cancelled");
  } finally { process.env = previousEnv; globalThis.fetch = originalFetch; }
});
