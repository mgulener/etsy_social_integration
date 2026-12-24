import { createAmazonPilotRows, type AmazonPilotConfig, type AmazonPilotSource } from "@/lib/amazon/pilot";
import { createAmazonShirtWorkbook } from "@/lib/amazon/shirtTemplate";
import { requireAdminRequest } from "@/lib/auth/session";

export const runtime = "nodejs";

type ExportRequest = {
  source?: AmazonPilotSource;
  config?: AmazonPilotConfig;
};

function validRequest(body: ExportRequest) {
  const source = body.source;
  const config = body.config;
  return Boolean(
    source &&
    config &&
    Number.isInteger(source.listingId) &&
    /^(?:pp|pb)[a-z0-9]+$/i.test(config.designCode.trim()) &&
    Array.isArray(config.colors) &&
    config.colors.length > 0 &&
    config.colors.length <= 50 &&
    Array.isArray(config.sizes) &&
    config.sizes.length > 0 &&
    config.sizes.length <= 20 &&
    Number.isFinite(config.price) &&
    config.price > 0 &&
    Number.isFinite(config.quantity) &&
    config.quantity >= 0 &&
    config.itemName.trim()
  );
}

export async function POST(request: Request) {
  const unauthorized = await requireAdminRequest();
  if (unauthorized) return unauthorized;

  let body: ExportRequest;
  try {
    body = await request.json() as ExportRequest;
  } catch {
    return Response.json({ error: "Geçersiz istek." }, { status: 400 });
  }

  if (!validRequest(body)) {
    return Response.json({ error: "Amazon Excel ayarları eksik veya geçersiz." }, { status: 400 });
  }

  try {
    const rows = createAmazonPilotRows(body.source!, body.config!);
    const workbook = createAmazonShirtWorkbook(rows);
    const filename = `amazon-shirt-${body.source!.listingId}-${body.config!.designCode.toLowerCase()}.xlsx`;

    return new Response(new Uint8Array(workbook), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    console.error("Amazon SHIRT workbook generation failed", error);
    return Response.json({ error: "Amazon Excel dosyası oluşturulamadı." }, { status: 500 });
  }
}
