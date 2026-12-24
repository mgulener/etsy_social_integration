"use client";

import { useMemo, useState } from "react";
import type { AmazonBatchFailure, AmazonBatchItem } from "@/lib/amazon/batch";

type ListingSummary = {
  listingId: number;
  title: string;
  imageUrl: string | null;
  tags: string[];
  url: string | null;
};

type Props = {
  listings: ListingSummary[];
  totalKnown: number;
  initialSearch: string;
};

type PrepareResponse = {
  items: AmazonBatchItem[];
  failures: AmazonBatchFailure[];
  duplicateDesignCodes: Array<{ designCode: string; listingIds: number[] }>;
};

export function AmazonBatchBuilder({ listings, totalKnown, initialSearch }: Props) {
  const [query, setQuery] = useState(initialSearch);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [prepared, setPrepared] = useState<PrepareResponse | null>(null);
  const [state, setState] = useState<"idle" | "preparing" | "exporting" | "error">("idle");
  const [error, setError] = useState("");
  const visibleListings = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("tr");
    if (!normalized) return listings;
    return listings.filter((listing) =>
      `${listing.title} ${listing.listingId} ${listing.tags.join(" ")}`.toLocaleLowerCase("tr").includes(normalized)
    );
  }, [listings, query]);
  const selected = new Set(selectedIds);
  const readyItems = prepared?.items.filter((item) => item.ready) ?? [];
  const variantCount = readyItems.reduce((sum, item) => sum + item.variantCount, 0);
  const imageCount = readyItems.reduce((sum, item) => sum + item.mainImageCount, 0);

  function toggle(id: number) {
    setSelectedIds((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      return current.length < 50 ? [...current, id] : current;
    });
    setPrepared(null);
  }

  function selectVisible() {
    setSelectedIds((current) => [...new Set([...current, ...visibleListings.map((listing) => listing.listingId)])].slice(0, 50));
    setPrepared(null);
  }

  function clearSelection() {
    setSelectedIds([]);
    setPrepared(null);
  }

  async function prepare() {
    if (!selectedIds.length || state === "preparing") return;
    setState("preparing");
    setError("");
    try {
      const response = await fetch("/api/amazon/batch/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingIds: selectedIds })
      });
      const data = await response.json() as PrepareResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || "Ürünler analiz edilemedi.");
      setPrepared(data);
      setState("idle");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ürünler analiz edilemedi.");
      setState("error");
    }
  }

  async function download() {
    if (!prepared || !readyItems.length || state === "exporting") return;
    setState("exporting");
    setError("");
    try {
      const response = await fetch("/api/amazon/batch/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: readyItems })
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(data.error || "Toplu Amazon Excel'i oluşturulamadı.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `amazon-shirt-batch-${new Date().toISOString().slice(0, 10)}.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
      setState("idle");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Toplu Amazon Excel'i oluşturulamadı.");
      setState("error");
    }
  }

  return (
    <div className="amazon-batch-grid">
      <section className="panel amazon-batch-picker">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">1 · Ürün seçimi</p>
            <h2>{selectedIds.length} ürün seçildi</h2>
          </div>
          <span className="muted">{listings.length} aktif sonuç · toplam {totalKnown} kayıt</span>
        </div>
        <form className="amazon-batch-toolbar" action="/amazon">
          <input name="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Christmas, Santa, listing ID…" />
          <button type="submit" className="ghost-button">Mağazada ara</button>
          <button type="button" className="ghost-button" onClick={selectVisible}>Görünenleri seç</button>
          <button type="button" className="ghost-button" onClick={clearSelection}>Seçimi temizle</button>
        </form>
        <div className="amazon-batch-list">
          {visibleListings.map((listing) => (
            <label key={listing.listingId} className={selected.has(listing.listingId) ? "selected" : ""}>
              <input type="checkbox" checked={selected.has(listing.listingId)} onChange={() => toggle(listing.listingId)} />
              {listing.imageUrl ? <img src={listing.imageUrl} alt="" /> : <span className="amazon-image-placeholder" />}
              <span><strong>{listing.title}</strong><small>{listing.listingId}</small></span>
            </label>
          ))}
          {!visibleListings.length ? <p className="muted">Bu aramayla eşleşen aktif ürün yok.</p> : null}
        </div>
        <div className="amazon-batch-actions">
          <button type="button" onClick={prepare} disabled={!selectedIds.length || state === "preparing"}>
            {state === "preparing" ? "Etsy varyasyonları okunuyor…" : "Seçilenleri analiz et"}
          </button>
          <span className="muted">En fazla 50 ürün / işlem</span>
        </div>
      </section>

      <section className="panel amazon-batch-results">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">2 · Hazırlık kontrolü</p>
            <h2>{prepared ? `${readyItems.length} ürün hazır` : "Önce ürünleri analiz edin"}</h2>
          </div>
          {prepared ? <span className="badge text-bg-secondary">{variantCount} varyasyon</span> : null}
        </div>
        {error ? <div className="check-danger amazon-batch-message">{error}</div> : null}
        {prepared?.duplicateDesignCodes.length ? (
          <div className="check-danger amazon-batch-message">
            Tekrarlanan tasarım kodları: {prepared.duplicateDesignCodes.map((item) => item.designCode).join(", ")}. Bunları tek tek kontrol edin.
          </div>
        ) : null}
        {prepared ? (
          <>
            <div className="amazon-batch-summary">
              <div><strong>{readyItems.length}</strong><span>hazır ürün</span></div>
              <div><strong>{variantCount}</strong><span>child varyasyon</span></div>
              <div><strong>{imageCount}</strong><span>gerekli MAIN görsel</span></div>
              <div><strong>{prepared.items.length - readyItems.length + prepared.failures.length}</strong><span>manuel kontrol</span></div>
            </div>
            <div className="table-shell">
              <table className="table table-hover align-middle mb-0">
                <thead><tr><th>Ürün</th><th>Kod</th><th>Renk × beden</th><th>Durum</th><th /></tr></thead>
                <tbody>
                  {prepared.items.map((item) => (
                    <tr key={item.listingId}>
                      <td>{item.source.title}<div className="muted">{item.listingId}</div></td>
                      <td><code>{item.config.designCode || "—"}</code></td>
                      <td>{item.config.colors.length} × {item.config.sizes.length} = {item.variantCount}</td>
                      <td>
                        <span className={`badge ${item.ready ? "text-bg-success" : "text-bg-warning"}`}>{item.ready ? "Hazır" : "Kontrol"}</span>
                        {[...item.blockers, ...item.warnings].map((message) => <small className="amazon-row-message" key={message}>{message}</small>)}
                      </td>
                      <td><a className="button ghost-button compact-button" href={`/amazon/pilot/${item.listingId}`}>Düzenle</a></td>
                    </tr>
                  ))}
                  {prepared.failures.map((failure) => (
                    <tr key={`failure-${failure.listingId}`}><td>{failure.listingId}</td><td>—</td><td>—</td><td><span className="badge text-bg-danger">Okunamadı</span><small className="amazon-row-message">{failure.error}</small></td><td /></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="amazon-export-box">
              <div><strong>Tek Amazon dosyası hazırla</strong><p>{readyItems.length} parent ürün ve {variantCount} varyasyon aynı SHIRT şablonuna yazılır. Görseller bedenler arasında tekrar kullanılabilir; her tasarım–renk çifti için bir MAIN görsel yeterlidir.</p></div>
              <button type="button" onClick={download} disabled={!readyItems.length || state === "exporting"}>{state === "exporting" ? "Excel hazırlanıyor…" : "Toplu Amazon Excel indir"}</button>
            </div>
          </>
        ) : (
          <div className="amazon-empty-state">
            <strong>Tek tek ürün formu doldurmayacağız.</strong>
            <p>Ürünleri soldan seçin. Sistem SKU’daki pp/pb kodunu, renkleri, bedenleri, Gildan 64000 bilgilerini, Generic marka ve GTIN muafiyetini otomatik hazırlasın.</p>
          </div>
        )}
      </section>
    </div>
  );
}
