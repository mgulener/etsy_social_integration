import { getCurrentSession } from "@/lib/auth/session";
import { getListingForAmazonPilot } from "@/lib/etsy/client";
import { decodeHtmlEntities } from "@/lib/etsy/listings";
import { findDuplicateDesignCodes, inspectAmazonBatchItem } from "@/lib/amazon/batch";
import { createAmazonPilotSource, defaultAmazonPilotConfig } from "@/lib/amazon/pilot";

export const runtime = "nodejs";

function validIds(value: unknown): value is number[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 50 && value.every((id) => Number.isSafeInteger(id) && id > 0);
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null) as { listingIds?: unknown } | null;
  if (!validIds(body?.listingIds)) {
    return Response.json({ error: "1 ile 50 arasında geçerli Etsy ürünü seçin." }, { status: 400 });
  }

  const items = [];
  const failures: Array<{ listingId: number; error: string }> = [];
  const listingIds = [...new Set(body.listingIds)];
  const concurrency = 5;
  for (let offset = 0; offset < listingIds.length; offset += concurrency) {
    const chunk = listingIds.slice(offset, offset + concurrency);
    const results = await Promise.all(chunk.map(async (listingId) => {
      try {
        const live = await getListingForAmazonPilot(listingId, session.userId);
        const source = createAmazonPilotSource(
          {
            ...live.listing,
            title: decodeHtmlEntities(live.listing.title),
            description: decodeHtmlEntities(live.listing.description ?? "")
          },
          live.inventory
        );
        return { item: inspectAmazonBatchItem(source, defaultAmazonPilotConfig(source)) };
      } catch (error) {
        console.error(`[AMAZON_BATCH] Etsy read failed for ${listingId}`, error);
        return { failure: { listingId, error: "Etsy canlı ürün veya varyasyon bilgisi okunamadı." } };
      }
    }));
    for (const result of results) {
      if (result.item) items.push(result.item);
      if (result.failure) failures.push(result.failure);
    }
  }

  const duplicateDesignCodes = findDuplicateDesignCodes(items);
  if (duplicateDesignCodes.length) {
    const duplicateIds = new Set(duplicateDesignCodes.flatMap((entry) => entry.listingIds));
    for (const item of items) {
      if (!duplicateIds.has(item.listingId)) continue;
      item.ready = false;
      item.blockers.push("Aynı tasarım kodunu kullanan başka bir seçili ürün var.");
    }
  }

  return Response.json({ items, failures, duplicateDesignCodes });
}
