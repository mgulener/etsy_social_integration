import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "../app/api/cron/pinterest/publish/route";

let activeFetch: typeof fetch;
const dispatchFetch: typeof fetch = (input, init) => activeFetch(input, init);

for (const failure of ["lost-response", "receipt-db", "rate-limit"]) {
  test(`Pinterest cron reports ${failure} as failure and retains a safe queue state`, async () => {
    const previousEnv = { ...process.env };
    const previousFetch = globalThis.fetch;
    Object.assign(process.env, { AUTOMATION_USER_ID: "owner", CRON_SECRET: "test-secret",
      NEXT_PUBLIC_SUPABASE_URL: "https://pinterest-cron.test", SUPABASE_SERVICE_ROLE_KEY: "test-role" });
    const row = { id: "q1", etsy_listing_id: 123, etsy_image_id: null, board_id: "board",
      title: "Test product", description: "Test description.", image_url: "https://image.test/1.jpg",
      destination_url: "https://www.etsy.com/listing/123", status: "pending", attempt_count: 0,
      scheduled_at: new Date(0).toISOString() };
    let sends = 0;
    globalThis.fetch = dispatchFetch;
    activeFetch = async (input, init) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      if (url.origin === "https://api.pinterest.com" && url.pathname === "/v5/pins") {
        assert.equal(request.method, "POST"); sends++;
        if (failure === "lost-response") throw new Error("Response lost");
        return failure === "rate-limit" ? Response.json({ error: "rate limited" }, { status: 429 }) : Response.json({ id: "remote-pin" });
      }
      assert.equal(url.origin, "https://pinterest-cron.test");
      if (url.pathname.endsWith("user_settings")) return Response.json({ user_id: "owner", pinterest_enabled: true,
        pinterest_access_token: "test-pinterest-token", dry_run: false });
      if (url.pathname.endsWith("pinterest_posts")) {
        if (request.method === "POST") return Response.json({ message: "Receipt unavailable" }, { status: 500 });
        return Response.json(url.searchParams.has("etsy_listing_id") ? null : []);
      }
      assert.ok(url.pathname.endsWith("pin_queue"));
      if (request.method === "PATCH") {
        Object.assign(row, await request.json());
        return request.headers.get("prefer")?.includes("return=representation") ? Response.json({ ...row }) : new Response(null, { status: 204 });
      }
      return Response.json(row.status === "pending" ? [{ ...row }] : []);
    };
    try {
      assert.equal((await GET(new Request("https://app.test/api/cron/pinterest/publish"))).status, 401);
      const request = () => new Request("https://app.test/api/cron/pinterest/publish", { headers: { authorization: "Bearer test-secret" } });
      const response = await GET(request());
      assert.equal(response.status, 502);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const body = await response.json();
      assert.equal(sends, 1);
      assert.equal(row.status, failure === "rate-limit" ? "pending" : "needs_review");
      assert.equal(failure === "rate-limit" ? body.retried : body.needsReview, 1);
      if (failure !== "rate-limit") {
        await GET(request());
        assert.equal(sends, 1);
      }
    } finally { process.env = previousEnv; globalThis.fetch = previousFetch; }
  });
}
