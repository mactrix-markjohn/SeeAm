import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { currentVendor } from "@/lib/auth";
import { ANGLES, categoryById } from "@/lib/categories";
import { config } from "@/lib/config";
import { baseUrl } from "@/lib/url";
import { productDetail, productStats, productUrl } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { formatDims, formatNaira } from "@/lib/util";
import { StatusBadge } from "@/components/StatusBadge";
import { PhotoStrip } from "@/components/PhotoStrip";
import { ProductViewer } from "@/components/ProductViewer";
import type { ScaleReport } from "@/lib/optimize";
import { ActionButton, AutoRefresh, DeleteButton, ShareBox } from "./ProductActions";

export default async function ProductPage({ params }: PageProps<"/dashboard/products/[id]">) {
  const vendor = (await currentVendor())!;
  const { id } = await params;
  const detail = await productDetail(id);
  if (!detail || (detail.product.vendor_id !== vendor.id && !vendor.is_admin)) notFound();
  const { product, photos, job } = detail;

  const modelUrl = storage.publicUrl(job?.optimised_glb_path);
  const posterUrl = storage.publicUrl(job?.poster_path);
  const report = job?.scale_report ? (JSON.parse(job.scale_report) as ScaleReport) : null;
  const freeRegenLeft = Math.max(0, config.freeRegenerations - product.regenerations_used);
  const shareUrl = vendor.slug ? `${await baseUrl()}${productUrl(vendor, product)}` : null;
  const [stats7, stats30] = await Promise.all([productStats(product.id, 7), productStats(product.id, 30)]);

  return (
    <div className="space-y-6">
      {product.status === "processing" && <AutoRefresh productId={product.id} />}
      <Link href="/dashboard" className="hint hover:underline">← All products</Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{product.name}{product.variant ? ` · ${product.variant}` : ""}</h1>
          <p className="hint">
            {categoryById(product.category).label} · {formatDims(product.height_cm, product.width_cm, product.depth_cm)}
            {product.price_ngn ? ` · ${formatNaira(product.price_ngn)}` : ""}
          </p>
        </div>
        <StatusBadge status={product.status} />
      </div>

      {product.reject_reason && (
        <div className="card border-danger/30 bg-[#fbeceb] p-4 text-sm">
          <p className="font-semibold">Note from SeeAm</p>
          <p className="whitespace-pre-line">{product.reject_reason}</p>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          {product.status === "processing" && (
            <div className="card flex aspect-square flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-soft border-t-brand" />
              <p className="font-semibold">
                {job?.status === "optimising" ? "Making it true to size and light for phones…" : "Building your 3D model…"}
              </p>
              {job?.status === "generating" && (
                <div className="h-2 w-48 overflow-hidden rounded-full bg-brand-soft" role="progressbar" aria-valuenow={job.progress ?? 0} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-brand transition-all" style={{ width: `${Math.max(5, job.progress ?? 0)}%` }} />
                </div>
              )}
              <p className="hint">This usually takes 5–10 minutes. You can leave this page; we’ll keep working.</p>
            </div>
          )}
          {modelUrl && product.status !== "processing" && (
            <ProductViewer
              src={modelUrl}
              poster={posterUrl}
              alt={product.name}
              modelBytes={job?.file_size}
              eager
              capturePosterUrl={job && !job.poster_rendered && job.status === "done" ? `/api/products/${product.id}/poster` : undefined}
            />
          )}
          {!modelUrl && product.status !== "processing" && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {ANGLES.map((a) => {
                const p = photos.find((x) => x.angle === a.id);
                return (
                  <div key={a.id} className="space-y-1">
                    <div className="aspect-[3/4] overflow-hidden rounded-xl bg-[#efece5]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p && <img src={storage.publicUrl(p.storage_path)!} alt={a.label} className="h-full w-full object-cover" />}
                    </div>
                    <p className="text-xs text-muted">{a.label}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          {product.status === "draft" && (
            <div className="card space-y-3 p-5">
              <h2 className="font-semibold">Generate the 3D model</h2>
              {product.credit_state === "reserved" ? (
                <p className="hint">This retry is free.</p>
              ) : (
                <p className="hint">Uses 1 credit. You have {vendor.credit_balance}.</p>
              )}
              {vendor.credit_balance > 0 || product.credit_state === "reserved" ? (
                <ActionButton url={`/api/products/${product.id}/generate`} label="Generate 3D model" />
              ) : (
                <Link href="/dashboard/credits" className="btn-primary w-full">Buy credits</Link>
              )}
              {product.credit_state !== "reserved" && <DeleteButton productId={product.id} />}
            </div>
          )}

          {product.status === "needs_review" && (
            <div className="card space-y-3 p-5">
              <h2 className="font-semibold">Check your model</h2>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                <li>Spin it. Does it look like your product from every side?</li>
                <li>Tap “View in your space” and check it’s the right size next to something you know.</li>
              </ul>
              {product.vendor_approved ? (
                <p className="rounded-xl bg-brand-soft p-3 text-sm text-brand">
                  You approved this model. Our team is giving it a final check, usually within a few hours.
                </p>
              ) : (
                <>
                  <ActionButton url={`/api/products/${product.id}/approve`} label="Approve and publish" />
                  <ActionButton
                    url={`/api/products/${product.id}/generate`}
                    body={{ regenerate: true }}
                    variant="secondary"
                    label={freeRegenLeft > 0 ? `Try again (${freeRegenLeft} free)` : "Try again (1 credit)"}
                    confirm={freeRegenLeft > 0 ? undefined : "This retry uses 1 credit. Continue?"}
                  />
                </>
              )}
            </div>
          )}

          {product.status === "live" && shareUrl && (
            <>
              <ShareBox url={shareUrl} productName={product.name} qrDataUrl={await QRCode.toDataURL(shareUrl, { margin: 1, width: 512 })} />
              <Link href={productUrl(vendor, product)} className="btn-secondary w-full" target="_blank">Open product page</Link>
            </>
          )}

          {(product.status === "live" || stats30.view > 0) && (
            <div className="card p-5">
              <h2 className="mb-3 font-semibold">Activity</h2>
              <table className="w-full text-sm">
                <thead className="text-left text-muted">
                  <tr><th className="pb-2 font-medium" /><th className="pb-2 text-right font-medium">7 days</th><th className="pb-2 text-right font-medium">30 days</th></tr>
                </thead>
                <tbody>
                  {([["Page views", "view"], ["Spun in 3D", "interact"], ["Opened AR", "ar_launch"], ["WhatsApp taps", "whatsapp_tap"]] as const).map(([label, k]) => (
                    <tr key={k} className="border-t border-line">
                      <td className="py-2">{label}</td>
                      <td className="py-2 text-right tabular-nums">{stats7[k]}</td>
                      <td className="py-2 text-right tabular-nums">{stats30[k]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {vendor.is_admin ? (
            <Link href={`/admin/compare/${product.id}`} className="btn-secondary w-full">Compare Tripo models (admin)</Link>
          ) : null}

          {modelUrl && <PhotoStrip photos={photos} />}

          {report && (
            <details className="card p-5 text-sm">
              <summary className="cursor-pointer font-semibold">Model details</summary>
              <dl className="mt-3 grid grid-cols-2 gap-y-1">
                <dt className="text-muted">Size in AR</dt>
                <dd>W {report.finalSizeCm[0]} × H {report.finalSizeCm[1]} × D {report.finalSizeCm[2]} cm</dd>
                <dt className="text-muted">File size</dt>
                <dd>{job?.file_size ? (job.file_size / 1024 / 1024).toFixed(2) + " MB" : "–"}</dd>
                <dt className="text-muted">Faces</dt>
                <dd>{job?.face_count?.toLocaleString() ?? "–"}</dd>
              </dl>
              {report.mode === "uniform" && (
                <p className="mt-3 rounded-xl bg-warn-soft p-3">
                  The model’s shape doesn’t quite match your measurements. Double-check them; our team will also review this.
                </p>
              )}
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
