import {
  createAmazonPilotRows,
  detectPotentialTrademarkTerms,
  type AmazonPilotConfig,
  type AmazonPilotSource
} from "@/lib/amazon/pilot";

export type AmazonBatchItem = {
  listingId: number;
  source: AmazonPilotSource;
  config: AmazonPilotConfig;
  ready: boolean;
  blockers: string[];
  warnings: string[];
  variantCount: number;
  mainImageCount: number;
};

export type AmazonBatchFailure = {
  listingId: number;
  error: string;
};

export function inspectAmazonBatchItem(
  source: AmazonPilotSource,
  config: AmazonPilotConfig
): AmazonBatchItem {
  const blockers: string[] = [];
  const warnings: string[] = [];
  const trademarkTerms = detectPotentialTrademarkTerms(source);

  if (!/^(?:pp|pb)[a-z0-9]+$/i.test(config.designCode.trim())) {
    blockers.push("SKU içinde pp veya pb ile başlayan tasarım kodu bulunamadı.");
  }
  if (!config.colors.length) blockers.push("Renk varyasyonu bulunamadı.");
  if (!config.sizes.length) blockers.push("Beden varyasyonu bulunamadı.");
  if (!config.itemName.trim()) blockers.push("Amazon başlığı boş.");
  if (trademarkTerms.length) {
    blockers.push(`Olası marka içeriği: ${trademarkTerms.join(", ")}. Manuel inceleme gerekli.`);
  }
  if (!source.imageUrls.length) warnings.push("Kaynak görsel bulunamadı.");
  if (config.countryOfOrigin !== "United States") {
    warnings.push("Üretim ülkesi United States olarak doğrulanmalı.");
  }

  return {
    listingId: source.listingId,
    source,
    config,
    ready: blockers.length === 0,
    blockers,
    warnings,
    variantCount: config.colors.length * config.sizes.length,
    mainImageCount: config.colors.length
  };
}

export function createAmazonBatchRows(items: AmazonBatchItem[]) {
  const readyItems = items.filter((item) => item.ready);
  const seenSkus = new Set<string>();

  return readyItems.flatMap((item) => {
    const rows = createAmazonPilotRows(item.source, item.config);
    for (const row of rows) {
      const sku = String(row.sku ?? "");
      if (!sku || seenSkus.has(sku)) {
        throw new Error(`Duplicate or missing Amazon SKU: ${sku || "(empty)"}`);
      }
      seenSkus.add(sku);
    }
    return rows;
  });
}

export function findDuplicateDesignCodes(items: AmazonBatchItem[]) {
  const listingIdsByCode = new Map<string, number[]>();
  for (const item of items) {
    const code = item.config.designCode.trim().toLowerCase();
    if (!code) continue;
    listingIdsByCode.set(code, [...(listingIdsByCode.get(code) ?? []), item.listingId]);
  }

  return [...listingIdsByCode.entries()]
    .filter(([, listingIds]) => listingIds.length > 1)
    .map(([designCode, listingIds]) => ({ designCode, listingIds }));
}
