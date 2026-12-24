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

type Receipt = {
  receipt_id: number;
  grandtotal?: { amount: number; divisor: number; currency_code: string };
  transactions?: { title: string; quantity: number }[];
};

function preview(receipt: Receipt) {
  const total = receipt.grandtotal;
  const items = receipt.transactions ?? [];
  return {
    total: total && total.divisor > 0
      ? new Intl.NumberFormat("tr-TR", { style: "currency", currency: total.currency_code })
          .format(total.amount / total.divisor)
      : "",
    items: items.map(item => `${item.quantity} × ${item.title}`).join("\n")
  };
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
    const previews: Record<string, ReturnType<typeof preview>> = {};
    const withPreview = new URL(request.url).searchParams.get("preview") === "1";
    for (let offset = 0; ; offset += 100) {
      const page = await getEtsyJson<{count: number; results: Receipt[]}>(
        `/shops/${shop}/receipts?was_paid=true&sort_on=updated&sort_order=desc&limit=100&offset=${offset}`, userId
      );
      for (const receipt of page.results) {
        const id = String(receipt.receipt_id);
        ids.push(id);
        if (withPreview) previews[id] = preview(receipt);
      }
      if (page.results.length < 100 || ids.length >= page.count || ids.length >= 500) break;
    }
    return Response.json({ shop, ids, ...(withPreview && { previews }) }, { headers });
  } catch {
    return new Response(null, { status: 503 });
  }
}
