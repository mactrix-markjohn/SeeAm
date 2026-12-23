import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { notFound } from "next/navigation";
import { baseUrl } from "@/lib/url";
import { liveProductBySlugs, productBySlugs, productUrl } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { formatNaira } from "@/lib/util";
import { ModelStage } from "@/components/ModelStage";
import { Logo } from "@/components/Logo";
import { ShopAvatar } from "@/components/ShopAvatar";
import type { ScaleReport } from "@/lib/optimize";
import { Unavailable } from "./Unavailable";
import { ShareButton, TrackView, WhatsAppButton } from "./ShopperActions";

type Props = PageProps<"/p/[vendor]/[product]">;

function ogKey(posterPath: string | null) {
  return posterPath ? posterPath.replace(/poster(-\w+)?\.(jpg|webp)$/, "og$1.jpg") : null;
}

/** The size the model really has in the room (matches the entered size unless the model was flagged). */
function realSize(job: { scale_report: string | null }, p: { width_cm: number; height_cm: number; depth_cm: number }) {
  const r = job.scale_report ? (JSON.parse(job.scale_report) as ScaleReport) : null;
  const [w, h, d] = r?.finalSizeCm ?? [p.width_cm, p.height_cm, p.depth_cm];
  return { w, h, d };
}

const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { vendor: vs, product: ps } = await params;
  const d = await liveProductBySlugs(vs, ps);
  if (!d) {
    const any = await productBySlugs(vs, ps);
    return any ? { title: `${any.product.name}, not available`, robots: { index: false } } : { title: "Product not found" };
  }
  const { product, vendor, job } = d;
  const size = realSize(job ?? { scale_report: null }, product);
  const title = product.price_ngn ? `${product.name}, ${formatNaira(product.price_ngn)}` : product.name;
  const description = `See it in your own space at real size: ${n(size.w)} wide, ${n(size.d)} deep, ${n(size.h)} cm high. From ${vendor.business_name}${vendor.city ? `, ${vendor.city}` : ""}.`;
  const origin = await baseUrl();
  const og = storage.publicUrl(ogKey(job?.poster_path ?? null));
  const image = og ? `${origin}${og}` : null;
  const url = `${origin}${productUrl(vendor, product)}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: "SeeAm", title, description, url, images: image ? [{ url: image, width: 1200, height: 630, alt: product.name }] : [] },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : [] },
  };
}

export default async function ShopperProductPage({ params, searchParams }: Props) {
  const { vendor: vs, product: ps } = await params;
  const autoAR = (await searchParams).ar === "1";
  const d = await liveProductBySlugs(vs, ps);
  if (!d || !d.job?.optimised_glb_path) {
    const any = await productBySlugs(vs, ps);
    if (!any) notFound();
    return <Unavailable vendor={any.vendor} product={any.product} />;
  }
  const { product, vendor, job } = d;
  const url = `${await baseUrl()}${productUrl(vendor, product)}`;
  const size = realSize(job, product);
  const waNumber = (vendor.whatsapp ?? vendor.phone).replace(/[^\d]/g, "");
  const waMessage = `Hello ${vendor.business_name}, I'm interested in the ${product.name}${product.variant ? ` (${product.variant})` : ""} I saw on SeeAm: ${url}`;
  const chatHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(waMessage)}`;
  // Computers have no camera view, so they get a code that opens it on a phone.
  const qr = await QRCode.toString(url.replace("/p/", "/ar/"), { type: "svg", margin: 0, color: { dark: "#121317", light: "#ffffff" } });

  const logo = storage.publicUrl(vendor.logo_path);
  const dims = [
    ["Width", size.w],
    ["Depth", size.d],
    ["Height", size.h],
  ] as const;

  return (
    <div className="relative min-h-full overflow-clip">
      <TrackView productId={product.id} />
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2 sm:px-6">
        <Link href={`/v/${vendor.slug}`} className="flex min-w-0 items-center gap-2.5 text-ink-2 no-underline hover:text-ink">
          <ShopAvatar name={vendor.business_name ?? "Shop"} logo={logo} size={30} />
          <span className="truncate text-[14.5px] font-medium">{vendor.business_name}</span>
        </Link>
        <Logo size={21} />
      </header>

      <main className="mx-auto grid pointer-coarse:pb-40 w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-x-14 px-5 pb-14 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pt-6">
        <div className="-mx-2 lg:sticky lg:top-6 lg:mx-0 lg:self-start">
          <ModelStage
            src={storage.publicUrl(job.optimised_glb_path)!}
            poster={storage.publicUrl(job.poster_path)}
            alt={`3D model of the ${product.name}`}
            size={size}
            modelBytes={job.file_size}
            trackProductId={product.id}
            showAR={false}
            chatHref={chatHref}
            autoAR={autoAR}
          />
        </div>

        <section className="relative pt-2 lg:pt-10">
          <h1 className="cond text-[46px] sm:text-[60px]">{product.name}</h1>
          {product.variant && <p className="mt-2 text-[17px] text-ink-2">{product.variant}</p>}
          {product.price_ngn != null && <p className="mt-3 text-[22px] font-semibold text-brass">{formatNaira(product.price_ngn)}</p>}

          <dl className="mt-5 grid grid-cols-3 border-y border-line">
            {dims.map(([label, v], i) => (
              <div key={label} className={`py-3 ${i ? "border-l border-line pl-4" : ""}`}>
                <dd className="figure text-[32px]">
                  {n(v)}
                  <span className="ml-1 text-[14px] font-medium text-ink-3" style={{ fontStretch: "100%" }}>
                    cm
                  </span>
                </dd>
                <dt className="mt-1 text-[13px] text-ink-2">{label}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[14.5px] text-ink-2">Measured by the seller. In your space it appears at exactly this size.</p>

          <div className="mt-6 grid gap-2.5">
            <div className="hidden items-center gap-5 rounded-[var(--r-panel)] border border-line-strong p-5 pointer-fine:flex">
              <div className="w-[132px] shrink-0 rounded-[var(--r)] bg-white p-2.5 [&>svg]:block [&>svg]:w-full" role="img" aria-label="QR code that opens this product on your phone" dangerouslySetInnerHTML={{ __html: qr }} />
              <div>
                <p className="text-[19px] font-semibold">See it in your space</p>
                <p className="mt-1 text-[15px] text-ink-2">Scan this with your phone’s camera. The product appears in front of you at its real size.</p>
              </div>
            </div>
            <WhatsAppButton productId={product.id} href={chatHref} />
          </div>

          {product.description && (
            <p className="mt-7 max-w-[60ch] text-[16px] leading-[1.65] whitespace-pre-line text-ink-2">{product.description}</p>
          )}

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
            <Link href={`/v/${vendor.slug}`} className="flex min-w-0 items-center gap-3 text-ink no-underline">
              <ShopAvatar name={vendor.business_name ?? "Shop"} logo={logo} size={44} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{vendor.business_name}</span>
                <span className="block truncate text-[14px] text-ink-3">{vendor.city ?? "See all their products"}</span>
              </span>
            </Link>
            <ShareButton title={product.name} url={url} />
          </div>
          <p className="mt-4 text-[13.5px] text-ink-3">Payment and delivery are arranged directly with the seller.</p>
        </section>
      </main>
    </div>
  );
}
