import { AmazonBatchBuilder } from "./AmazonBatchBuilder";
import { requireAdminSession } from "@/lib/auth/session";
import { createListingsRepository } from "@/lib/repositories/listingsRepository";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AmazonTransferPage({ searchParams }: PageProps) {
  await requireAdminSession();
  const params = (await searchParams) ?? {};
  const search = first(params.search)?.trim() ?? "";
  const result = await createListingsRepository().list({
    page: 1,
    pageSize: 200,
    search: search || undefined
  });
  const listings = result.rows
    .filter((listing) => listing.state === "active")
    .map((listing) => ({
      listingId: listing.etsy_listing_id,
      title: listing.title,
      imageUrl: listing.image_url,
      tags: listing.tags ?? [],
      url: listing.url
    }));

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Amazon ürün aktarımı</p>
          <h1>Toplu aktarım merkezi</h1>
          <p>Etsy ürünlerini kontrol edin, tek Excel dosyasında Amazon taslağına dönüştürün.</p>
        </div>
        <span className="badge text-bg-secondary">Yayınlama yapmaz</span>
      </div>

      <section className="amazon-workflow" aria-label="Amazon aktarım adımları">
        <div><strong>1</strong><span>Ürünleri seç</span></div>
        <div><strong>2</strong><span>Varyasyonları doğrula</span></div>
        <div><strong>3</strong><span>Tek Excel indir</span></div>
        <div><strong>4</strong><span>Görselleri tamamla</span></div>
      </section>

      <AmazonBatchBuilder listings={listings} totalKnown={result.total} initialSearch={search} />
    </main>
  );
}
