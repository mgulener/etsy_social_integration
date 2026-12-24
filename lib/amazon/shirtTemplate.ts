import path from "node:path";
import * as XLSX from "xlsx";
import type { AmazonPilotRow } from "@/lib/amazon/pilot";

const TEMPLATE_PATH = path.join(process.cwd(), "public", "templates", "amazon", "SHIRT.xlsm");
const TEMPLATE_SHEET = "Template";
const BROWSE_DATA_SHEET = "Browse Data";
const HEADER_ROW = 5;
const FIRST_DATA_ROW = 7;

function cellText(value: unknown) {
  if (value === null || value === undefined) return "";
  return String(value);
}

function setCell(
  worksheet: XLSX.WorkSheet,
  columnByKey: Map<string, number>,
  rowNumber: number,
  key: string,
  value: string | number | null | undefined
) {
  const column = columnByKey.get(key);
  if (column === undefined) throw new Error(`Amazon template column is missing: ${key}`);
  if (value === null || value === undefined || value === "") return;

  const address = XLSX.utils.encode_cell({ r: rowNumber - 1, c: column });
  const sampleAddress = XLSX.utils.encode_cell({ r: 5, c: column });
  const sample = worksheet[sampleAddress] as XLSX.CellObject | undefined;
  const isNumber = typeof value === "number";
  worksheet[address] = {
    ...(sample?.s ? { s: sample.s } : {}),
    ...(sample?.z ? { z: sample.z } : {}),
    t: isNumber ? "n" : "s",
    v: value
  } as XLSX.CellObject;
}

const keys = {
  sku: "contribution_sku#1.value",
  productType: "product_type#1.value",
  action: "::record_action",
  parentage: "parentage_level[marketplace_id=ATVPDKIKX0DER]#1.value",
  parentSku: "child_parent_sku_relationship[marketplace_id=ATVPDKIKX0DER]#1.parent_sku",
  variation: "variation_theme#1.name",
  name: "item_name[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  highlight: "title_differentiation[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  brand: "brand[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  productIdType: "amzn1.volt.ca.product_id_type",
  modelNumber: "model_number[marketplace_id=ATVPDKIKX0DER]#1.value",
  modelName: "model_name[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  description: "product_description[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  bullet1: "bullet_point[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  bullet2: "bullet_point[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#2.value",
  bullet3: "bullet_point[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#3.value",
  bullet4: "bullet_point[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#4.value",
  bullet5: "bullet_point[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#5.value",
  style: "style[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  department: "department[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  gender: "target_gender[marketplace_id=ATVPDKIKX0DER]#1.value",
  age: "age_range_description[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  sizeSystem: "shirt_size[marketplace_id=ATVPDKIKX0DER]#1.size_system",
  sizeClass: "shirt_size[marketplace_id=ATVPDKIKX0DER]#1.size_class",
  size: "shirt_size[marketplace_id=ATVPDKIKX0DER]#1.size",
  bodyType: "shirt_size[marketplace_id=ATVPDKIKX0DER]#1.body_type",
  heightType: "shirt_size[marketplace_id=ATVPDKIKX0DER]#1.height_type",
  material: "material[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  fabric: "fabric_type[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  numberOfItems: "number_of_items[marketplace_id=ATVPDKIKX0DER]#1.value",
  packageQuantity: "item_package_quantity[marketplace_id=ATVPDKIKX0DER]#1.value",
  specialSize: "special_size_type[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  colorMap: "color[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.standardized_values#1",
  color: "color[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  fit: "fit_type[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  care: "care_instructions[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  unitCount: "unit_count[marketplace_id=ATVPDKIKX0DER]#1.value",
  unitType: "unit_count[marketplace_id=ATVPDKIKX0DER]#1.type[language_tag=en_US].value",
  neck: "neck[marketplace_id=ATVPDKIKX0DER]#1.neck_style[language_tag=en_US]#1.value",
  topStyle: "top_style[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  sleeveLength: "sleeve[marketplace_id=ATVPDKIKX0DER]#1.length_description#1.value",
  sleeveType: "sleeve[marketplace_id=ATVPDKIKX0DER]#1.type[language_tag=en_US]#1.value",
  closure: "closure[marketplace_id=ATVPDKIKX0DER]#1.type[language_tag=en_US]#1.value",
  fabricWeight: "apparel_fabric_weight_class[marketplace_id=ATVPDKIKX0DER]#1.value",
  condition: "condition_type[marketplace_id=ATVPDKIKX0DER]#1.value",
  listPrice: "list_price[marketplace_id=ATVPDKIKX0DER]#1.value",
  importDesignation: "import_designation[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value",
  fulfillment: "fulfillment_availability#1.fulfillment_channel_code",
  quantity: "fulfillment_availability#1.quantity",
  price: "purchasable_offer[marketplace_id=ATVPDKIKX0DER][audience=ALL]#1.our_price#1.schedule#1.value_with_tax",
  shippingTemplate: "merchant_shipping_group[marketplace_id=ATVPDKIKX0DER]#1.value",
  countryOfOrigin: "country_of_origin[marketplace_id=ATVPDKIKX0DER]#1.value",
  printingMethod: "compliance_printing_method[marketplace_id=ATVPDKIKX0DER]#1.value",
  weaveType: "compliance_weave_type[marketplace_id=ATVPDKIKX0DER]#1.value",
  shirtType: "compliance_shirt_type[marketplace_id=ATVPDKIKX0DER]#1.value"
} as const;

function fillRow(
  worksheet: XLSX.WorkSheet,
  columnByKey: Map<string, number>,
  rowNumber: number,
  row: AmazonPilotRow
) {
  const isChild = row.relationship_type === "Child";
  const displayName = isChild
    ? `${cellText(row.item_name)}, ${cellText(row.color)}, ${cellText(row.amazon_size_value)}`
    : cellText(row.item_name);
  const put = (key: string, value: string | number | null | undefined) =>
    setCell(worksheet, columnByKey, rowNumber, key, value);

  put(keys.sku, row.sku);
  put(keys.productType, row.amazon_product_type);
  put(keys.action, "(Default) Create or Replace");
  put(keys.parentage, row.relationship_type);
  if (isChild) put(keys.parentSku, row.parent_sku);
  put(keys.variation, "Size/Color");
  put(keys.name, displayName);
  put(keys.highlight, "Original graphic T-shirt");
  put(keys.brand, row.brand_name);
  put(keys.productIdType, "GTIN Exempt");
  put(keys.modelNumber, row.model_number);
  put(keys.modelName, row.model_name);
  put(keys.description, row.product_description);
  put(keys.bullet1, row.bullet_point_1);
  put(keys.bullet2, row.bullet_point_2);
  put(keys.bullet3, row.bullet_point_3);
  put(keys.bullet4, row.bullet_point_4);
  put(keys.bullet5, row.bullet_point_5);
  put(keys.style, row.style);
  put(keys.department, row.department);
  put(keys.gender, row.target_gender);
  put(keys.age, row.age_range_description);
  put(keys.material, row.material);
  put(keys.fabric, row.fabric_type);
  put(keys.numberOfItems, row.number_of_items);
  put(keys.packageQuantity, row.item_package_quantity);
  put(keys.fit, row.fit_type);
  put(keys.care, row.care_instructions);
  put(keys.unitCount, row.unit_count);
  put(keys.unitType, row.unit_count_type);
  put(keys.neck, row.neck_style);
  put(keys.topStyle, row.top_style);
  put(keys.sleeveLength, row.sleeve_length_description);
  put(keys.sleeveType, row.sleeve_type);
  put(keys.closure, row.closure_type);
  put(keys.fabricWeight, row.apparel_fabric_weight_class);
  put(keys.countryOfOrigin, row.country_of_origin);
  put(keys.printingMethod, row.compliance_printing_method);
  put(keys.weaveType, row.compliance_weave_type);
  put(keys.shirtType, row.compliance_shirt_type);

  if (isChild) {
    put(keys.sizeSystem, row.shirt_size_system);
    put(keys.sizeClass, row.shirt_size_class);
    put(keys.size, row.amazon_size_value);
    put(keys.bodyType, row.shirt_body_type);
    put(keys.heightType, row.shirt_height_type);
    put(keys.specialSize, row.special_size_type);
    put(keys.colorMap, row.color_map);
    put(keys.color, row.color);
    put(keys.condition, row.condition_type);
    put(keys.listPrice, Number(row.price_usd));
    put(keys.importDesignation, row.import_designation);
    put(keys.fulfillment, row.fulfillment_channel);
    put(keys.quantity, Number(row.quantity));
    put(keys.price, Number(row.price_usd));
    put(keys.shippingTemplate, row.shipping_template);
  }
}

export function createAmazonShirtWorkbook(rows: AmazonPilotRow[]) {
  if (rows.length < 2 || rows[0]?.relationship_type !== "Parent") {
    throw new Error("A parent row and at least one child row are required.");
  }

  const workbook = XLSX.readFile(TEMPLATE_PATH, { cellStyles: true, cellDates: true });
  const worksheet = workbook.Sheets[TEMPLATE_SHEET];
  if (!worksheet) throw new Error("Amazon SHIRT template sheet is missing.");
  const browseData = workbook.Sheets[BROWSE_DATA_SHEET];
  if (browseData) {
    delete browseData.A2;
    delete browseData.B2;
  }

  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1:JT6");
  const columnByKey = new Map<string, number>();
  for (let column = range.s.c; column <= range.e.c; column += 1) {
    const address = XLSX.utils.encode_cell({ r: HEADER_ROW - 1, c: column });
    const key = cellText(worksheet[address]?.v);
    if (key) columnByKey.set(key, column);
  }

  rows.forEach((row, index) => fillRow(worksheet, columnByKey, FIRST_DATA_ROW + index, row));
  worksheet["!ref"] = XLSX.utils.encode_range({
    s: { r: 0, c: range.s.c },
    e: { r: FIRST_DATA_ROW + rows.length - 2, c: range.e.c }
  });

  return XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
    compression: true,
    cellStyles: true
  }) as Buffer;
}
