import type {
  EtsyInventoryProduct,
  EtsyListing,
  EtsyListingInventory,
  EtsyMoney
} from "@/lib/etsy/types";

export type AmazonPilotGarment = "unisex_tshirt";

export type AmazonPilotSource = {
  listingId: number;
  title: string;
  description: string;
  url: string | null;
  imageUrls: string[];
  price: number | null;
  currency: string;
  sourceSkus: string[];
  garmentOptions: Record<AmazonPilotGarment, {
    sizes: string[];
    colors: string[];
    price: number | null;
  }>;
};

export type AmazonPilotConfig = {
  garment: AmazonPilotGarment;
  designCode: string;
  colors: string[];
  sizes: string[];
  price: number;
  quantity: number;
  itemName: string;
  modelNumber: string;
  modelName: string;
  material: string;
  fabricType: string;
  countryOfOrigin: string;
  shippingTemplate: string;
};

export type AmazonPilotRow = Record<string, string | number>;

const GARMENTS = {
  unisex_tshirt: {
    amazonProductType: "SHIRT",
    skuSegment: "tee",
    label: "Unisex T-Shirt",
    sleeveLength: "Short Sleeve",
    sleeveType: "Cuff Sleeve",
    neckStyle: "Crew Neck"
  }
} as const;

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"];

const POTENTIAL_TRADEMARKS = [
  { label: "Dr Pepper", pattern: /\bdr\.?\s*pepper\b/i }
];

export function detectPotentialTrademarkTerms(source: Pick<AmazonPilotSource, "title" | "description">) {
  const text = `${source.title}\n${source.description}`;
  return POTENTIAL_TRADEMARKS.filter((item) => item.pattern.test(text)).map((item) => item.label);
}

function moneyToNumber(money?: EtsyMoney) {
  if (!money || !Number.isFinite(money.amount) || !Number.isFinite(money.divisor) || money.divisor <= 0) {
    return null;
  }

  return money.amount / money.divisor;
}

function normalizeSize(value: string) {
  const compact = value.trim().toUpperCase().replaceAll("-", " ").replaceAll("_", " ");
  const aliases: Record<string, string> = {
    "X SMALL": "XS",
    "YOUTH X SMALL": "XS",
    "YOUTH EXTRA SMALL": "XS",
    "EXTRA SMALL": "XS",
    SMALL: "S",
    "YOUTH SMALL": "S",
    MEDIUM: "M",
    "YOUTH MEDIUM": "M",
    LARGE: "L",
    "YOUTH LARGE": "L",
    "X LARGE": "XL",
    "YOUTH X LARGE": "XL",
    "YOUTH EXTRA LARGE": "XL",
    "EXTRA LARGE": "XL",
    "2X LARGE": "2XL",
    "XX LARGE": "2XL"
  };

  return aliases[compact] ?? compact.replaceAll(" ", "");
}

function unique<T>(values: T[]) {
  return [...new Set(values)];
}

function enabledOffer(product: EtsyInventoryProduct) {
  return product.offerings?.find((offer) => offer.is_deleted !== true && offer.is_enabled !== false);
}

function garmentDetails(products: EtsyInventoryProduct[], garment: AmazonPilotGarment) {
  const prefix = garment === "unisex_tshirt" ? /^Unisex T-Shirt\s+/i : /$a/;
  const matching = products.flatMap((product) => {
    const optionValues = (product.property_values ?? []).flatMap((property) => property.values ?? []);
    const garmentValue = optionValues.find((value) => prefix.test(value));
    if (!garmentValue) return [];
    const colorValue = optionValues.find((value) => value !== garmentValue) ?? "";
    return [{
      size: normalizeSize(garmentValue.replace(prefix, "")),
      color: colorValue.trim(),
      price: moneyToNumber(enabledOffer(product)?.price)
    }];
  });
  const sizes = unique(matching.map((item) => item.size)).sort(
    (a, b) => (SIZE_ORDER.indexOf(a) === -1 ? 99 : SIZE_ORDER.indexOf(a)) - (SIZE_ORDER.indexOf(b) === -1 ? 99 : SIZE_ORDER.indexOf(b))
  );

  return {
    sizes,
    colors: unique(matching.map((item) => item.color).filter(Boolean)),
    price: matching.map((item) => item.price).find((price) => price !== null) ?? null
  };
}

export function extractDesignCode(values: Array<string | null | undefined>) {
  for (const value of values) {
    const skuSegment = value?.match(/(?:^|-)((?:pp|pb)[a-z0-9]+)(?=-|$)/i);
    if (skuSegment) return skuSegment[1].toLowerCase();
  }

  for (const value of values) {
    const fallback = value?.match(/\b((?:pp|pb))[\s_-]?([a-z0-9]+)\b/i);
    if (fallback) return `${fallback[1]}${fallback[2]}`.toLowerCase();
  }

  return "";
}

export function createAmazonPilotSource(
  listing: EtsyListing,
  inventory: EtsyListingInventory
): AmazonPilotSource {
  const products = inventory.products ?? [];
  const offers = products.map(enabledOffer).filter(Boolean);
  const listingPrice = moneyToNumber(listing.price);
  const offerPrice = offers.map((offer) => moneyToNumber(offer?.price)).find((price) => price !== null) ?? null;
  const sourceSkus = unique([
    ...(listing.skus ?? []),
    ...products.map((product) => product.sku?.trim() ?? "").filter(Boolean)
  ]);
  const images = listing.Images ?? listing.images ?? [];
  const imageUrls = unique(
    images
      .map((image) => image.url_fullxfull ?? image.url_570xN ?? "")
      .filter(Boolean)
  );

  return {
    listingId: listing.listing_id,
    title: listing.title,
    description: listing.description ?? "",
    url: listing.url ?? null,
    imageUrls,
    price: listingPrice ?? offerPrice,
    currency: listing.price?.currency_code ?? offers[0]?.price?.currency_code ?? "USD",
    sourceSkus,
    garmentOptions: {
      unisex_tshirt: garmentDetails(products, "unisex_tshirt")
    }
  };
}

export function defaultAmazonPilotConfig(source: AmazonPilotSource): AmazonPilotConfig {
  const designCode = extractDesignCode([...source.sourceSkus, source.title, source.description]);
  const hasPotentialTrademark = detectPotentialTrademarkTerms(source).length > 0;

  return {
    garment: "unisex_tshirt",
    designCode,
    colors: source.garmentOptions.unisex_tshirt.colors.length
      ? source.garmentOptions.unisex_tshirt.colors
      : ["Maroon"],
    sizes: source.garmentOptions.unisex_tshirt.sizes.length
      ? source.garmentOptions.unisex_tshirt.sizes
      : ["S", "M", "L", "XL", "2XL"],
    price: source.currency === "USD"
      ? source.garmentOptions.unisex_tshirt.price ?? source.price ?? 29.9
      : 29.9,
    quantity: 999,
    itemName: hasPotentialTrademark
      ? "Unisex Retro Graphic T-Shirt, Short Sleeve Tee"
      : source.title,
    modelNumber: "64000",
    modelName: "Gildan Softstyle Adult T-Shirt",
    material: "Cotton",
    fabricType: "100% Ring Spun Cotton",
    countryOfOrigin: "United States",
    shippingTemplate: "PODBul US Apparel"
  };
}

function slug(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function sizeSku(size: string) {
  return slug(size).replace(/^x-small$/, "xs").replace(/^small$/, "s").replace(/^medium$/, "m").replace(/^large$/, "l").replace(/^x-large$/, "xl");
}

function colorSku(color: string) {
  const normalized = slug(color);
  const standardCodes: Record<string, string> = {
    maroon: "mrn",
    black: "blk",
    charcoal: "chr",
    white: "wht",
    navy: "nvy",
    "forest-green": "fgr",
    purple: "pur",
    red: "red",
    blue: "blu",
    green: "grn",
    gray: "gry",
    grey: "gry"
  };

  return standardCodes[normalized] ?? normalized;
}

function amazonColorMap(color: string) {
  const normalized = slug(color);
  const maps: Record<string, string> = {
    black: "Black",
    white: "White",
    charcoal: "Grey",
    gray: "Grey",
    grey: "Grey",
    sand: "Beige",
    red: "Red",
    maroon: "Red",
    navy: "Blue",
    blue: "Blue",
    "forest-green": "Green",
    green: "Green",
    purple: "Purple"
  };

  return maps[normalized] ?? color;
}

export function amazonShirtSizeValue(size: string) {
  const normalized = normalizeSize(size);
  const values: Record<string, string> = {
    XXS: "XX-Small (xx_s)",
    XS: "X-Small",
    S: "Small",
    M: "Medium",
    L: "Large",
    XL: "X-Large",
    "2XL": "XX-Large (xx_l)",
    "3XL": "3X-Large",
    "4XL": "4X-Large",
    "5XL": "5X-Large"
  };

  return values[normalized] ?? size;
}

function cleanSentence(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export function createAmazonPilotRows(source: AmazonPilotSource, config: AmazonPilotConfig) {
  const garment = GARMENTS[config.garment];
  const designCode = slug(config.designCode);
  const baseSku = `thecozycedar-${designCode}-${garment.skuSegment}`;
  const parentSku = `${baseSku}-parent`;
  const hasPotentialTrademark = detectPotentialTrademarkTerms(source).length > 0;
  const safeDescription = hasPotentialTrademark
    ? `Comfortable ${garment.label.toLowerCase()} featuring an original graphic design. Made for everyday wear with a modern classic fit.`
    : cleanSentence(source.description).slice(0, 2000);
  const common = {
    source_etsy_listing_id: source.listingId,
    source_etsy_url: source.url ?? "",
    amazon_product_type: garment.amazonProductType,
    parent_sku: parentSku,
    variation_theme: "Size/Color",
    item_name: cleanSentence(config.itemName),
    brand_name: "Generic",
    manufacturer: "Gildan",
    product_id_exemption: "Yes",
    model_number: config.modelNumber,
    model_name: config.modelName,
    department: "Unisex",
    target_gender: "Unisex",
    age_range_description: "Adult",
    shirt_size_system: "US",
    shirt_size_class: "Alpha",
    shirt_body_type: "Regular",
    shirt_height_type: "Regular",
    material: config.material,
    fabric_type: config.fabricType,
    fit_type: "Modern Fit",
    sleeve_length_description: garment.sleeveLength,
    sleeve_type: garment.sleeveType,
    neck_style: garment.neckStyle,
    top_style: "Pullover",
    closure_type: "Pull On",
    care_instructions: "Machine Wash",
    style: "Casual",
    weave_type: "Knitted",
    special_feature: "Tear Away Label",
    special_size_type: "Standard",
    apparel_size_class: "Alpha",
    apparel_fabric_weight_class: "Lightweight",
    number_of_items: 1,
    item_package_quantity: 1,
    unit_count: 1,
    unit_count_type: "Count",
    bullet_point_1: `${garment.label} with an original graphic design for everyday wear.`,
    bullet_point_2: "Unisex adult crew-neck T-shirt with a comfortable modern fit.",
    bullet_point_3: "Soft lightweight shirt with a smooth surface designed for vivid printing.",
    bullet_point_4: `Made to order and available in ${config.colors.length} garment colors and ${config.sizes.length} alpha sizes.`,
    bullet_point_5: "Taped neck and shoulders plus a tear-away label for everyday comfort.",
    product_description: safeDescription,
    main_image_url: "",
    other_image_url_1: "",
    other_image_url_2: "",
    price_usd: config.price.toFixed(2),
    quantity: config.quantity,
    condition_type: "New",
    fulfillment_channel: "Fulfillment by Merchant (Default)",
    shipping_template: config.shippingTemplate,
    country_of_origin: config.countryOfOrigin.trim() || "Unknown",
    import_designation: "Imported",
    compliance_printing_method: "Other",
    compliance_weave_type: "Knitted",
    compliance_shirt_type: "T-Shirt"
  };

  const parent: AmazonPilotRow = {
    ...common,
    sku: parentSku,
    relationship_type: "Parent",
    size: "",
    color: "",
    price_usd: "",
    quantity: "",
    condition_type: "",
    fulfillment_channel: "",
    shipping_template: ""
  };
  const children = config.colors.flatMap((color) =>
    config.sizes.map((size) => ({
      ...common,
      sku: `${baseSku}-${colorSku(color)}-${sizeSku(size)}`,
      relationship_type: "Child",
      color,
      color_map: amazonColorMap(color),
      size,
      amazon_size_value: amazonShirtSizeValue(size)
    }))
  );

  return [parent, ...children];
}

function spreadsheetSafe(value: string) {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

function tsvCell(value: string | number) {
  const safe = spreadsheetSafe(String(value));
  return /[\t\r\n"]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function createAmazonPilotTsv(rows: AmazonPilotRow[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  return [
    headers.map(tsvCell).join("\t"),
    ...rows.map((row) => headers.map((header) => tsvCell(row[header] ?? "")).join("\t"))
  ].join("\r\n");
}

export function getAmazonPilotGarmentLabel(garment: AmazonPilotGarment) {
  return GARMENTS[garment].label;
}
