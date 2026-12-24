import { createHmac, timingSafeEqual } from "node:crypto";
import { getCurrentSession, getSessionSecret } from "@/lib/auth/session";
import { getEtsyAccessToken, getEtsyApiKey, getEtsyShopId } from "@/lib/etsy/auth";

async function getEtsyJson<T>(path: string, userId: string): Promise<T> {
  const response = await fetch("https://api.etsy.com/v3/application" + path, {
    headers: {
      Authorization: "Bearer " + await getEtsyAccessToken(userId),
      "x-api-key": await getEtsyApiKey(userId)
    },
    cache: "no-store"
  });
  if (!response.ok) throw new Error("Etsy orders unavailable");
  return response.json();
}

const headers = { "Cache-Control": "no-store" };

function signature(payload: string) {
  return createHmac("sha256", getSessionSecret()).update("android-orders:" + payload).digest();
}

export async function GET(request: Request) {
  const auth = request.headers.get("authorization");
  if (!auth) {
    const session = await getCurrentSession();
    if (!session) return new Response("Önce giriş yapın.", { status: 401 });
    const payload = Buffer.from(JSON.stringify({
      userId: session.userId,
      expires: Date.now() + 90 * 86400000
    })).toString("base64url");
    return new Response(payload + "." + signature(payload).toString("base64url"), {
      headers: { ...headers, "Content-Type": "text/plain", "Cross-Origin-Resource-Policy": "same-origin" }
    });
  }

  const [payload, mac] = auth.replace(/^Bearer /, "").split(".");
  const provided = Buffer.from(mac ?? "", "base64url");
  const expected = signature(payload);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return new Response(null, { status: 401 });
  }
  const { userId, expires } = JSON.parse(Buffer.from(payload, "base64url").toString());
  if (expires <= Date.now()) return new Response(null, { status: 401 });

  try {
    const shop = await getEtsyShopId(userId);
    const ids: string[] = [];
    for (let offset = 0; ; offset += 100) {
      const page = await getEtsyJson<{count: number; results: {receipt_id: number}[]}>(
        `/shops/${shop}/receipts?was_paid=true&sort_on=updated&sort_order=desc&limit=100&offset=${offset}`, userId
      );
      ids.push(...page.results.map(row => String(row.receipt_id)));
      if (page.results.length < 100 || ids.length >= page.count || ids.length >= 500) break;
    }
    return Response.json({ shop, ids }, { headers });
  } catch {
    return new Response(null, { status: 503 });
  }
}
