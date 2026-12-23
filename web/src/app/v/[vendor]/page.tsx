import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { liveShopProducts, vendorBySlug } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { formatNaira } from "@/lib/util";
import { Logo } from "@/components/Logo";
import { ShopAvatar } from "@/components/ShopAvatar";

type Props = PageProps<"/v/[vendor]">;

async function load(slug: string) {
  const vendor = await vendorBySlug(slug);
  if (!vendor) return null;
  return { vendor, products: await liveShopProducts(vendor.id) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await load((await params).vendor);
  if (!d) return { title: "Shop not found" };
  return {
    title: d.vendor.business_name ?? "Shop",
    description: `See ${d.vendor.business_name}'s products in 3D and in your own room.`,
  };
}

/** SP-6: vendor storefront with all live products. */
export default async function Storefront({ params }: Props) {
  const d = await load((await params).vendor);
  if (!d) notFound();
  const { vendor, products } = d;
  const wa = (vendor.whatsapp ?? vendor.phone).replace(/[^\d]/g, "");
  const name = vendor.business_name ?? "Shop";

  return (
    <div className="relative min-h-full overflow-clip">
      <div className="spot -top-40 h-[520px] w-[900px]" aria-hidden="true" />
      <header className="relative mx-auto flex max-w-5xl items-center justify-between px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2 sm:px-6">
        <Logo size={21} />
      </header>

      <main className="relative mx-auto w-full max-w-5xl px-5 pb-14 sm:px-6">
        <section className="pt-8 pb-8 sm:pt-12">
          <ShopAvatar name={name} logo={storage.publicUrl(vendor.logo_path)} size={60} />
          <h1 className="cond mt-4 text-[52px] sm:text-[72px]">{name}</h1>
          {vendor.city && <p className="mt-2 text-[16px] text-ink-2">{vendor.city}</p>}
          <div className="mt-6 flex flex-wrap gap-2.5">
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener" className="btn-brass">
              Chat with the seller
            </a>
            {vendor.instagram && (
              <a href={`https://instagram.com/${vendor.instagram}`} target="_blank" rel="noopener" className="btn-out">
                @{vendor.instagram}
              </a>
            )}
          </div>
        </section>

        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-4">
          <h2 className="text-[17px] font-semibold">On the floor</h2>
          <p className="text-[14px] text-ink-3">{products.length === 1 ? "1 piece" : `${products.length} pieces`}, all viewable in your space</p>
        </div>

        {products.length === 0 ? (
          <p className="panel mt-4 px-5 py-6 text-ink-2">This shop has no products online yet.</p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 md:grid-cols-3">
            {products.map((p) => (
              <li key={p.id}>
                <Link href={`/p/${vendor.slug}/${p.slug}`} className="group block text-ink no-underline">
                  <div className="relative aspect-square overflow-hidden rounded-[var(--r-panel)] bg-raised">
                    <div className="spot top-[12%] h-[90%] w-[130%] opacity-80 transition-opacity duration-300 group-hover:opacity-100" aria-hidden="true" />
                    {!p.poster_path && (
                      <span className="absolute inset-0 flex items-center justify-center text-[14px] text-ink-3">Tap to view in 3D</span>
                    )}
                    {p.poster_path && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={storage.publicUrl(p.poster_path)!}
                        alt=""
                        loading="lazy"
                        className="relative h-full w-full object-contain p-3 transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    )}
                  </div>
                  <p className="mt-2.5 leading-snug font-semibold">{p.name}</p>
                  {p.price_ngn != null && <p className="text-[14.5px] text-brass">{formatNaira(p.price_ngn)}</p>}
                  <p className="text-[13px] text-ink-3">
                    {[p.width_cm, p.depth_cm, p.height_cm].map((v) => (Number.isInteger(v) ? v : v.toFixed(1))).join(" × ")} cm
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-14 text-center text-[14px] text-ink-3">
          3D listings made with{" "}
          <Link href="/" className="font-semibold text-ink-2 hover:text-ink">
            SeeAm
          </Link>
        </p>
      </main>
    </div>
  );
}
