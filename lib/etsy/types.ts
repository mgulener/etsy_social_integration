export type EtsyImage = {
  listing_image_id?: number;
  url_75x75?: string;
  url_170x135?: string;
  url_570xN?: string;
  url_fullxfull?: string;
  alt_text?: string;
};

export type EtsyListing = {
  listing_id: number;
  shop_section_id?: number | null;
  title: string;
  description?: string;
  tags?: string[];
  url?: string;
  state: string;
  price?: EtsyMoney;
  quantity?: number;
  skus?: string[];
  original_creation_timestamp?: number;
  created_timestamp?: number;
  creation_timestamp?: number;
  Images?: EtsyImage[];
  images?: EtsyImage[];
};

export type EtsyMoney = {
  amount: number;
  divisor: number;
  currency_code: string;
};

export type EtsyInventoryPropertyValue = {
  property_id?: number;
  property_name?: string;
  scale_id?: number | null;
  value_ids?: number[];
  values?: string[];
};

export type EtsyInventoryOffering = {
  offering_id?: number;
  price?: EtsyMoney;
  quantity?: number;
  is_enabled?: boolean;
  is_deleted?: boolean;
};

export type EtsyInventoryProduct = {
  product_id?: number;
  sku?: string;
  property_values?: EtsyInventoryPropertyValue[];
  offerings?: EtsyInventoryOffering[];
};

export type EtsyListingInventory = {
  products?: EtsyInventoryProduct[];
};

export type EtsyShopSection = {
  shop_section_id: number;
  title: string;
  rank?: number;
  active_listing_count?: number;
};

export type EtsyShopSectionsResponse = {
  count: number;
  results: EtsyShopSection[];
};

export type EtsyListingsResponse = {
  count: number;
  results: EtsyListing[];
};

export type NormalizedEtsyListing = {
  tags?: string[];
  etsyListingId: number;
  etsyShopSectionId: number | null;
  etsyImageId: number | null;
  imageUrl: string | null;
  imageUrls: string[];
  title: string;
  description: string | null;
  destinationUrl: string | null;
  state: string;
  originalCreationTimestamp: number | null;
};
