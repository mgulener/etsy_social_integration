import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import {
  amazonShirtSizeValue,
  createAmazonPilotRows,
  createAmazonPilotSource,
  createAmazonPilotTsv,
  defaultAmazonPilotConfig,
  detectPotentialTrademarkTerms,
  extractDesignCode
} from "@/lib/amazon/pilot";
import { createAmazonShirtWorkbook } from "@/lib/amazon/shirtTemplate";
import { createAmazonBatchRows, findDuplicateDesignCodes, inspectAmazonBatchItem } from "@/lib/amazon/batch";

test("extractDesignCode normalizes the POD design identifier", () => {
  assert.equal(extractDesignCode(["THECOZYCEDAR-PB093-YOUTH-TEE"]), "pb093");
  assert.equal(extractDesignCode(["thecozycedar-pp417-black"]), "pp417");
  assert.equal(extractDesignCode(["design pb-104"]), "pb104");
  assert.equal(extractDesignCode(["no code"]), "");
});

test("potential trademark source text is not copied into the Amazon export", () => {
  const source = {
    listingId: 4587037787,
    title: "Youth Dr Pepper Retro Logo Tee",
    description: "Vintage Dr. Pepper soda shirt",
    url: "https://etsy.test/listing/4587037787",
    imageUrls: ["https://example.com/trademarked-image.jpg"],
    price: 29.9,
    currency: "USD",
    sourceSkus: ["thecozycedar-pb093"],
    garmentOptions: {
      unisex_tshirt: { sizes: ["S", "M", "L", "XL", "2XL"], colors: ["Maroon", "Black"], price: 29.9 }
    }
  };
  const config = defaultAmazonPilotConfig(source);
  const rows = createAmazonPilotRows(source, config);

  assert.deepEqual(detectPotentialTrademarkTerms(source), ["Dr Pepper"]);
  assert.equal(config.itemName, "Unisex Retro Graphic T-Shirt, Short Sleeve Tee");
  assert.doesNotMatch(String(rows[1].product_description), /dr\.?\s*pepper/i);
  assert.equal(rows[1].other_image_url_1, "");
});

test("creates a parent and stable child SKUs from Etsy inventory", () => {
  const source = createAmazonPilotSource(
    {
      listing_id: 4587037787,
      title: "Youth Retro Graphic T-Shirt",
      description: "Original graphic youth tee.",
      state: "active",
      price: { amount: 2990, divisor: 100, currency_code: "USD" },
      Images: [{ url_fullxfull: "https://example.com/main.jpg" }]
    },
    {
      products: [
        {
          sku: "thecozycedar-pb093-source",
          property_values: [
            { property_name: "Size", values: ["Unisex T-Shirt Small"] },
            { property_name: "Color", values: ["Maroon"] }
          ],
          offerings: [{ price: { amount: 2990, divisor: 100, currency_code: "USD" }, quantity: 12, is_enabled: true }]
        },
        {
          sku: "thecozycedar-pb093-source-m",
          property_values: [
            { property_name: "Size", values: ["Unisex T-Shirt Medium"] },
            { property_name: "Color", values: ["Maroon"] }
          ],
          offerings: [{ price: { amount: 2990, divisor: 100, currency_code: "USD" }, quantity: 12, is_enabled: true }]
        },
        {
          sku: "thecozycedar-pb093-source-black",
          property_values: [
            { property_name: "Size", values: ["Unisex T-Shirt Small"] },
            { property_name: "Color", values: ["Black"] }
          ],
          offerings: [{ price: { amount: 2990, divisor: 100, currency_code: "USD" }, quantity: 12, is_enabled: true }]
        }
      ]
    }
  );
  const config = defaultAmazonPilotConfig(source);
  const rows = createAmazonPilotRows(source, config);

  assert.deepEqual(source.garmentOptions.unisex_tshirt.sizes, ["S", "M"]);
  assert.deepEqual(source.garmentOptions.unisex_tshirt.colors, ["Maroon", "Black"]);
  assert.equal(config.designCode, "pb093");
  assert.equal(rows[0].sku, "thecozycedar-pb093-tee-parent");
  assert.equal(rows[0].price_usd, "");
  assert.equal(rows[0].quantity, "");
  assert.equal(rows[1].sku, "thecozycedar-pb093-tee-mrn-s");
  assert.equal(rows[2].sku, "thecozycedar-pb093-tee-mrn-m");
  assert.equal(rows[3].sku, "thecozycedar-pb093-tee-blk-s");
  assert.equal(rows[4].sku, "thecozycedar-pb093-tee-blk-m");
  assert.equal(rows[1].variation_theme, "Size/Color");
  assert.equal(rows[1].brand_name, "Generic");
  assert.equal(rows[1].manufacturer, "Gildan");
  assert.equal(rows[1].model_number, "64000");
  assert.equal(rows[1].fabric_type, "100% Ring Spun Cotton");
  assert.equal(rows[1].fit_type, "Modern Fit");
  assert.equal(rows[1].style, "Casual");
  assert.equal(rows[1].sleeve_type, "Cuff Sleeve");
  assert.equal(rows[1].shirt_body_type, "Regular");
  assert.equal(rows[1].shirt_height_type, "Regular");
  assert.equal(rows[1].closure_type, "Pull On");
  assert.equal(rows[1].care_instructions, "Machine Wash");
  assert.equal(rows[1].special_feature, "Tear Away Label");
  assert.equal(rows[1].product_id_exemption, "Yes");
});

test("maps apparel sizes to Amazon SHIRT accepted values", () => {
  assert.equal(amazonShirtSizeValue("S"), "Small");
  assert.equal(amazonShirtSizeValue("XL"), "X-Large");
  assert.equal(amazonShirtSizeValue("XXS"), "XX-Small (xx_s)");
  assert.equal(amazonShirtSizeValue("2XL"), "XX-Large (xx_l)");
});

test("official SHIRT workbook keeps the sample row and starts parent data on row 7", () => {
  const source = {
    listingId: 4603607688,
    title: "Retro Jolly Santa Unisex Graphic T-Shirt",
    description: "Original Christmas graphic tee.",
    url: "https://etsy.test/listing/4603607688",
    imageUrls: [],
    price: 29.9,
    currency: "USD",
    sourceSkus: ["thecozycedar-pp1354"],
    garmentOptions: {
      unisex_tshirt: { sizes: ["S", "2XL"], colors: ["Black"], price: 29.9 }
    }
  };
  const config = defaultAmazonPilotConfig(source);
  const rows = createAmazonPilotRows(source, config);
  const buffer = createAmazonShirtWorkbook(rows);
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const sheet = workbook.Sheets.Template;
  const browseData = workbook.Sheets["Browse Data"];

  assert.equal(sheet.A6.v, "ABC123");
  assert.equal(sheet.A7.v, "thecozycedar-pp1354-tee-parent");
  assert.equal(sheet.A8.v, "thecozycedar-pp1354-tee-blk-s");
  assert.equal(sheet.A9.v, "thecozycedar-pp1354-tee-blk-2xl");
  assert.equal(sheet.F7.v, "Size/Color");
  assert.equal(sheet.L7, undefined);
  assert.equal(sheet.L8, undefined);
  assert.equal(browseData.A2, undefined);
  assert.equal(browseData.B2, undefined);
  assert.equal(sheet.AP8.v, "Casual");
  assert.equal(sheet.AV9.v, "XX-Large (xx_l)");
  assert.equal(sheet.BB8.v, "Regular");
  assert.equal(sheet.BC8.v, "Regular");
  assert.equal(sheet.BB9.v, "Regular");
  assert.equal(sheet.BC9.v, "Regular");
  assert.equal(sheet.DE8.v, "Cuff Sleeve");
});

test("TSV export quotes multiline values and prevents spreadsheet formulas", () => {
  const tsv = createAmazonPilotTsv([{ sku: "safe", description: "line one\nline two", title: "=unsafe" }]);
  assert.match(tsv, /"line one\nline two"/);
  assert.match(tsv, /'=unsafe/);
});

test("batch inspection counts one MAIN image per color and combines ready families", () => {
  const makeSource = (listingId: number, code: string) => ({
    listingId,
    title: `Original ${code} Graphic T-Shirt`,
    description: "Original graphic tee.",
    url: `https://etsy.test/listing/${listingId}`,
    imageUrls: ["https://example.com/main.jpg"],
    price: 29.9,
    currency: "USD",
    sourceSkus: [`thecozycedar-${code}`],
    garmentOptions: {
      unisex_tshirt: { sizes: ["S", "M"], colors: ["Black", "White"], price: 29.9 }
    }
  });
  const firstSource = makeSource(1, "pp100");
  const secondSource = makeSource(2, "pb200");
  const first = inspectAmazonBatchItem(firstSource, defaultAmazonPilotConfig(firstSource));
  const second = inspectAmazonBatchItem(secondSource, defaultAmazonPilotConfig(secondSource));
  const rows = createAmazonBatchRows([first, second]);

  assert.equal(first.ready, true);
  assert.equal(first.variantCount, 4);
  assert.equal(first.mainImageCount, 2);
  assert.equal(rows.filter((row) => row.relationship_type === "Parent").length, 2);
  assert.equal(rows.filter((row) => row.relationship_type === "Child").length, 8);
  assert.deepEqual(findDuplicateDesignCodes([first, second]), []);
});

test("batch blocks trademark content and duplicate design codes", () => {
  const source = {
    listingId: 10,
    title: "Dr Pepper Shirt",
    description: "Graphic tee",
    url: null,
    imageUrls: [],
    price: 29.9,
    currency: "USD",
    sourceSkus: ["thecozycedar-pb093"],
    garmentOptions: {
      unisex_tshirt: { sizes: ["S"], colors: ["Black"], price: 29.9 }
    }
  };
  const item = inspectAmazonBatchItem(source, defaultAmazonPilotConfig(source));
  const duplicate = { ...item, listingId: 11, source: { ...source, listingId: 11 } };

  assert.equal(item.ready, false);
  assert.match(item.blockers.join(" "), /marka/i);
  assert.deepEqual(findDuplicateDesignCodes([item, duplicate]), [{ designCode: "pb093", listingIds: [10, 11] }]);
});
