import { notFound } from "next/navigation";
import { AmazonPilotBuilder } from "./AmazonPilotBuilder";
import { requireAdminSession } from "@/lib/auth/session";
import { createListingsRepository } from "@/lib/repositories/listingsRepository";
import { getListingForAmazonPilot } from "@/lib/etsy/client";
import { decodeHtmlEntities } from "@/lib/etsy/listings";
import {
  createAmazonPilotSource,
  defaultAmazonPilotConfig,
  type AmazonPilotSource
} from "@/lib/amazon/pilot";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ listingId: string }>;
};

function storedSource(listing: NonNullable<Awaited<ReturnType<ReturnType<typeof createListingsRepository>["getByEtsyListingId"]>>>): AmazonPilotSource {
  const imageUrls = Array.isArray(listing.image_urls)
    ? listing.image_urls.filter((value): value is string => typeof value === "string")
    : listing.image_url ? [listing.image_url] : [];

  return {
    listingId: listing.etsy_listing_id,
    title: listing.title,
    description: listing.description ?? "",
    url: listing.url,
    imageUrls,
    price: null,
    currency: "USD",
    sourceSkus: [],
    garmentOptions: {
      unisex_tshirt: { sizes: [], colors: [], price: null }
    }
  };
}

export default async function AmazonPilotPage({ params }: PageProps) {
  const session = await requireAdminSession();
  const { listingId: rawListingId } = await params;
  const listingId = Number(rawListingId);
  if (!Number.isSafeInteger(listingId) || listingId <= 0) notFound();

  const storedListing = await createListingsRepository().getByEtsyListingId(listingId);
  if (!storedListing) notFound();

  let source = storedSource(storedListing);
  let liveDataAvailable = false;

  try {
    const live = await getListingForAmazonPilot(listingId, session.userId);
    source = createAmazonPilotSource(
      {
        ...live.listing,
        title: decodeHtmlEntities(live.listing.title),
        description: decodeHtmlEntities(live.listing.description ?? "")
      },
      live.inventory
    );
    liveDataAvailable = true;
  } catch (error) {
    console.error(`[AMAZON_PILOT] Live Etsy read failed for ${listingId}`, error);
  }

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Amazon ürün aktarımı</p>
          <h1>Tek ürün pilotu</h1>
          <p>Etsy ilanını Amazon taslağına dönüştürün; kontrol etmeden hiçbir şey yayımlanmaz.</p>
        </div>
        <a className="button ghost-button" href="/etsy/listings">Etsy ürünlerine dön</a>
      </div>
      <AmazonPilotBuilder
        source={source}
        initialConfig={defaultAmazonPilotConfig(source)}
        liveDataAvailable={liveDataAvailable}
      />
    </main>
  );
}
