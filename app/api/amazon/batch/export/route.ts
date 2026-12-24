import { createAmazonBatchRows, inspectAmazonBatchItem, type AmazonBatchItem } from "@/lib/amazon/batch";
import { createAmazonShirtWorkbook } from "@/lib/amazon/shirtTemplate";
import { requireAdminRequest } from "@/lib/auth/session";

export const runtime = "nodejs";

function validItems(value: unknown): value is AmazonBatchItem[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 50 && value.every((item) => {
    if (!item || typeof item !== "object") return false;
    const candidate = item as AmazonBatchItem;
    return candidate.ready === true &&
      Number.isSafeInteger(candidate.listingId) &&
      candidate.source?.listingId === candidate.listingId &&
      /^(?:pp|pb)[a-z0-9]+$/i.test(candidate.config?.designCode?.trim() ?? "") &&
      Array.isArray(candidate.config?.colors) && candidate.config.colors.length > 0 && candidate.config.colors.length <= 50 &&
      Array.isArray(candidate.config?.sizes) && candidate.config.sizes.length > 0 && candidate.config.sizes.length <= 20;
  });
}

export async function POST(request: Request) {
  const unauthorized = await requireAdminRequest();
  if (unauthorized) return unauthorized;

  const body = await request.json().catch(() => null) as { items?: unknown } | null;
  if (!validItems(body?.items)) {
    return Response.json({ error: "Toplu aktarım verisi eksik veya geçersiz." }, { status: 400 });
  }

  try {
    const inspectedItems = body.items.map((item) => inspectAmazonBatchItem(item.source, item.config));
    if (inspectedItems.some((item) => !item.ready)) {
      return Response.json({ error: "Manuel kontrol gerektiren ürünler toplu dosyaya eklenemez." }, { status: 400 });
    }
    const rows = createAmazonBatchRows(inspectedItems);
    const workbook = createAmazonShirtWorkbook(rows);
    const date = new Date().toISOString().slice(0, 10);
    return new Response(new Uint8Array(workbook), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="amazon-shirt-batch-${date}.xlsx"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    console.error("Amazon batch workbook generation failed", error);
    return Response.json({ error: "Toplu Amazon Excel dosyası oluşturulamadı." }, { status: 500 });
  }
}
