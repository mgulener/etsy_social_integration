"use client";

import { useMemo, useState } from "react";
import {
  createAmazonPilotRows,
  detectPotentialTrademarkTerms,
  getAmazonPilotGarmentLabel,
  type AmazonPilotConfig,
  type AmazonPilotSource
} from "@/lib/amazon/pilot";

type Props = {
  source: AmazonPilotSource;
  initialConfig: AmazonPilotConfig;
  liveDataAvailable: boolean;
};

const STANDARD_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];

function numberValue(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function AmazonPilotBuilder({ source, initialConfig, liveDataAvailable }: Props) {
  const [config, setConfig] = useState(initialConfig);
  const [exportState, setExportState] = useState<"idle" | "working" | "error">("idle");
  const rows = useMemo(() => createAmazonPilotRows(source, config), [source, config]);
  const potentialTrademarkTerms = useMemo(() => detectPotentialTrademarkTerms(source), [source]);
  const availableSizes = source.garmentOptions[config.garment].sizes.length
    ? source.garmentOptions[config.garment].sizes
    : STANDARD_SIZES;
  const availableColors = source.garmentOptions[config.garment].colors.length
    ? source.garmentOptions[config.garment].colors
    : ["Maroon"];
  const designCodeValid = /^(?:pp|pb)[a-z0-9]+$/i.test(config.designCode.trim());
  const canDownload = designCodeValid && config.sizes.length > 0 && config.colors.length > 0 && config.price > 0 && config.itemName.trim().length > 0;

  function setField<K extends keyof AmazonPilotConfig>(key: K, value: AmazonPilotConfig[K]) {
    setConfig((current) => ({ ...current, [key]: value }));
  }

  function toggleSize(size: string) {
    setConfig((current) => ({
      ...current,
      sizes: current.sizes.includes(size)
        ? current.sizes.filter((item) => item !== size)
        : [...current.sizes, size]
    }));
  }

  function toggleColor(color: string) {
    setConfig((current) => ({
      ...current,
      colors: current.colors.includes(color)
        ? current.colors.filter((item) => item !== color)
        : [...current.colors, color]
    }));
  }

  async function downloadAmazonExcel() {
    if (!canDownload || exportState === "working") return;
    setExportState("working");

    try {
      const response = await fetch("/api/amazon/shirt-template", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, config })
      });
      if (!response.ok) throw new Error("Amazon Excel export failed");

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `amazon-shirt-${source.listingId}-${config.designCode.toLowerCase()}.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
      setExportState("idle");
    } catch {
      setExportState("error");
    }
  }

  return (
    <div className="amazon-pilot-grid">
      <section className="panel amazon-source-card">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Etsy kaynağı</p>
            <h2>{source.title}</h2>
          </div>
          <span className={`badge ${liveDataAvailable ? "text-bg-success" : "text-bg-warning"}`}>
            {liveDataAvailable ? "Canlı veri" : "Kayıtlı veri"}
          </span>
        </div>
        <div className="amazon-source-body">
          {source.imageUrls[0] ? <img src={source.imageUrls[0]} alt="Etsy ürün görseli" /> : null}
          <dl className="amazon-source-facts">
            <div><dt>İlan ID</dt><dd>{source.listingId}</dd></div>
            <div><dt>Etsy fiyatı</dt><dd>{source.price ? `${source.price.toFixed(2)} ${source.currency}` : "Bulunamadı"}</dd></div>
            <div><dt>Unisex T-Shirt</dt><dd>{source.garmentOptions.unisex_tshirt.sizes.join(", ") || "Bulunamadı"} · {source.garmentOptions.unisex_tshirt.price?.toFixed(2) ?? "—"} {source.currency}</dd></div>
            <div><dt>Renkler</dt><dd>{source.garmentOptions.unisex_tshirt.colors.join(", ") || "Bulunamadı"}</dd></div>
            <div><dt>Kaynak SKU</dt><dd>{source.sourceSkus.join(", ") || "Bulunamadı"}</dd></div>
          </dl>
          {source.url ? <a className="button ghost-button" href={source.url} target="_blank" rel="noreferrer">Etsy ilanını aç</a> : null}
        </div>
      </section>

      <section className="panel amazon-config-card">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Amazon dönüşümü</p>
            <h2>Pilot ayarları</h2>
          </div>
          <span className="badge text-bg-secondary">Yalnızca taslak</span>
        </div>

        <div className="form-grid amazon-form-grid">
          <label>
            Ürün türü
            <input value="Unisex T-Shirt" readOnly aria-readonly="true" />
          </label>
          <label>
            Tasarım kodu
            <input value={config.designCode} onChange={(event) => setField("designCode", event.target.value.toLowerCase())} placeholder="pb093" />
            {!designCodeValid ? <small className="field-error">SKU içindeki pb093 veya pp123 biçiminde bir kod gerekli.</small> : null}
          </label>
          <label>
            Amazon fiyatı (USD)
            <input type="number" min="0.01" step="0.01" value={config.price} onChange={(event) => setField("price", numberValue(event.target.value, 0))} />
          </label>
          <label>
            Stok
            <input type="number" min="0" step="1" value={config.quantity} onChange={(event) => setField("quantity", Math.max(0, Math.trunc(numberValue(event.target.value, 0))))} />
          </label>
          <label>
            Kargo şablonu
            <input value={config.shippingTemplate} onChange={(event) => setField("shippingTemplate", event.target.value)} />
          </label>
          <label>
            Blank model numarası
            <input value={config.modelNumber} onChange={(event) => setField("modelNumber", event.target.value)} placeholder="PODBul'dan doğrulayın" />
          </label>
          <label>
            Blank model adı
            <input value={config.modelName} onChange={(event) => setField("modelName", event.target.value)} />
          </label>
          <label>
            Malzeme
            <input value={config.material} onChange={(event) => setField("material", event.target.value)} placeholder="Örn. Cotton" />
          </label>
          <label>
            Kumaş içeriği
            <input value={config.fabricType} onChange={(event) => setField("fabricType", event.target.value)} placeholder="Örn. 100% Cotton" />
          </label>
          <label>
            Blank üretim ülkesi (Country of Origin)
            <input value={config.countryOfOrigin} onChange={(event) => setField("countryOfOrigin", event.target.value)} />
          </label>
          <label className="full-width">
            Amazon ürün başlığı
            <input value={config.itemName} onChange={(event) => setField("itemName", event.target.value)} />
          </label>
          <fieldset className="full-width size-fieldset">
            <legend>Renkler</legend>
            <div className="size-options">
              {availableColors.map((color) => (
                <label key={color}>
                  <input type="checkbox" checked={config.colors.includes(color)} onChange={() => toggleColor(color)} />
                  {color}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="full-width size-fieldset">
            <legend>Bedenler</legend>
            <div className="size-options">
              {availableSizes.map((size) => (
                <label key={size}>
                  <input type="checkbox" checked={config.sizes.includes(size)} onChange={() => toggleSize(size)} />
                  {size}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      <section className="panel amazon-preview-card">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Oluşturulan Amazon ailesi</p>
            <h2>{getAmazonPilotGarmentLabel(config.garment)} · {rows.length - 1} varyasyon</h2>
          </div>
          <button type="button" onClick={downloadAmazonExcel} disabled={!canDownload || exportState === "working"}>
            {exportState === "working" ? "Excel hazırlanıyor…" : "Amazon Excel indir"}
          </button>
        </div>

        <div className="amazon-checklist" aria-label="Yayın öncesi kontroller">
          {exportState === "error" ? <div className="check-danger">Excel oluşturulamadı. Ayarları kontrol edip yeniden deneyin.</div> : null}
          <div className={designCodeValid ? "check-ok" : "check-warn"}>Tasarım kodu: {designCodeValid ? config.designCode : "eksik"}</div>
          <div className="check-ok">Marka: Generic · GTIN muafiyeti: Yes</div>
          <div className="check-warn">Görseller: seçilen her renk için beyaz arka planlı ana görsel Amazon’da yüklenmeli</div>
          <div className={config.modelNumber.trim() === "64000" && config.fabricType.trim() ? "check-ok" : "check-warn"}>
            Blank: {config.modelNumber.trim() === "64000" && config.fabricType.trim() ? "Gildan 64000 özellikleri girildi" : "model ve kumaş bilgisi kontrol edilmeli"}
          </div>
          {potentialTrademarkTerms.length ? (
            <div className="check-danger">
              Kaynakta olası marka içeriği var: {potentialTrademarkTerms.join(", ")}. Başlık, açıklama ve görseller Amazon dosyasına taşınmadı.
            </div>
          ) : null}
          <div className={config.countryOfOrigin.trim() ? "check-ok" : "check-warn"}>
            Üretim ülkesi: {config.countryOfOrigin.trim() || "blank etiketi/PODBul bilgisiyle doğrulanmalı"}
          </div>
          <div className="check-ok">Baskı ve sipariş fulfillment konumu: United States</div>
          <div className="check-warn">Yayımlamadan önce başlık ile telif/marka durumunu doğrulayın</div>
        </div>

        <div className="table-shell">
          <table className="table table-hover align-middle mb-0">
            <thead><tr><th>İlişki</th><th>SKU</th><th>Renk</th><th>Beden</th><th>Fiyat</th><th>Stok</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={String(row.sku)}>
                  <td>{row.relationship_type}</td>
                  <td><code>{row.sku}</code></td>
                  <td>{row.color || "—"}</td>
                  <td>{row.size || "—"}</td>
                  <td>{row.price_usd ? `${row.price_usd} USD` : "—"}</td>
                  <td>{row.quantity || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted amazon-upload-note">
          İndirilen .xlsx dosyasını Seller Central → Add Products → Spreadsheet bölümünde doğrulayın. Parent satırı 7. satırdan, varyasyonlar 8. satırdan başlar. Bu ekran Amazon’a veya Etsy’ye veri yazmaz.
        </p>
      </section>
    </div>
  );
}
