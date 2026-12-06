import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { baseUrl } from "@/lib/url";
import { liveProductBySlugs, productUrl } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { formatDims, formatNaira } from "@/lib/util";
import { ProductViewer } from "@/components/ProductViewer";
import type { ScaleReport } from "@/lib/optimize";
import { TrackView, WhatsAppButton } from "./ShopperActions";

type Props = PageProps<"/p/[vendor]/[product]">;

function ogKey(posterPath: string | null) {
  return posterPath ? posterPath.replace(/poster(-\w+)?\.jpg$/, "og$1.jpg") : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { vendor: vs, product: ps } = await params;
  const d = await liveProductBySlugs(vs, ps);
  if (!d) return { title: "Product not found" };
  const { product, vendor, job } = d;
  const price = product.price_ngn ? ` · ${formatNaira(product.price_ngn)}` : "";
  const title = `${product.name}${price}`;
  const description =
    `See it in your room at real size (${formatDims(product.height_cm, product.width_cm, product.depth_cm)}). ` +
    `From ${vendor.business_name}${vendor.city ? `, ${vendor.city}` : ""}.`;
  const origin = await baseUrl();
  const og = storage.publicUrl(ogKey(job?.poster_path ?? null));
  const image = og ? `${origin}${og}` : null;
  const url = `${origin}${productUrl(vendor, product)}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: "SeeAm",
      title,
      description,
      url,
      images: image ? [{ url: image, width: 1200, height: 630, alt: product.name }] : [],
    },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : [] },
  };
}

export default async function ShopperProductPage({ params }: Props) {
  const { vendor: vs, product: ps } = await params;
  const d = await liveProductBySlugs(vs, ps);
  if (!d || !d.job?.optimised_glb_path) notFound();
  const { product, vendor, job } = d;
  const url = `${await baseUrl()}${productUrl(vendor, product)}`;
  // Show the size the model really has in AR (it matches the entered size unless the model was flagged).
  const report = job.scale_report ? (JSON.parse(job.scale_report) as ScaleReport) : null;
  const [arW, arH, arD] = report?.finalSizeCm ?? [product.width_cm, product.height_cm, product.depth_cm];
  const waNumber = (vendor.whatsapp ?? vendor.phone).replace(/[^\d]/g, "");
  const waMessage = `Hello ${vendor.business_name}, I saw the ${product.name}${product.variant ? ` (${product.variant})` : ""} on SeeAm and I'm interested: ${url}`;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-4 md:py-8">
      <TrackView productId={product.id} />
      <header className="mb-4 flex items-center gap-3">
        {vendor.logo_path && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={storage.publicUrl(vendor.logo_path)!} alt="" className="h-10 w-10 rounded-full border border-line object-cover" />
        )}
        <div className="min-w-0">
          <Link href={`/v/${vendor.slug}`} className="block truncate font-semibold hover:underline">{vendor.business_name}</Link>
          {vendor.city && <p className="hint truncate">{vendor.city}</p>}
        </div>
      </header>

      <div className="grid gap-6 md:grid-cols-[1.3fr_1fr]">
        <ProductViewer
          src={storage.publicUrl(job.optimised_glb_path)!}
          poster={storage.publicUrl(job.poster_path)}
          alt={`3D model of ${product.name}`}
          modelBytes={job.file_size}
          trackProductId={product.id}
        />

        <section className="space-y-4">
          <div>
            <h1 className="text-2xl font-bold leading-tight">{product.name}</h1>
            {product.variant && <p className="text-muted">{product.variant}</p>}
            {product.price_ngn != null && <p className="mt-2 text-2xl font-bold">{formatNaira(product.price_ngn)}</p>}
          </div>

          <div className="card p-4">
            <p className="text-sm font-medium text-muted">Real size</p>
            <dl className="mt-2 grid grid-cols-3 text-center">
              {([["Height", arH], ["Width", arW], ["Depth", arD]] as const).map(([l, v]) => (
                <div key={l}>
                  <dt className="text-xs text-muted">{l}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{Math.round(v)} cm</dd>
                </div>
              ))}
            </dl>
            <p className="hint mt-2 text-center">Shown at exactly this size in AR.</p>
          </div>

          {product.description && <p className="whitespace-pre-line text-[15px] leading-relaxed">{product.description}</p>}

          <WhatsAppButton productId={product.id} href={`https://wa.me/${waNumber}?text=${encodeURIComponent(waMessage)}`} />
          <p className="hint text-center">Sales and delivery are arranged directly with the seller.</p>
        </section>
      </div>

      <footer className="mt-10 border-t border-line py-5 text-center text-sm text-muted">
        3D view by <Link href="/" className="font-medium text-brand">SeeAm</Link>
      </footer>
    </main>
  );
}
