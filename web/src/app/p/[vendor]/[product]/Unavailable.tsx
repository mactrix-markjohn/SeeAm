import Link from "next/link";
import type { Product, Vendor } from "@/lib/db";
import { liveShopProducts } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { formatNaira } from "@/lib/util";
import { Logo } from "@/components/Logo";
import { ShopAvatar } from "@/components/ShopAvatar";

/** S6: shown when a shared link points at a listing that is hidden, being remade or not published yet. */
export async function Unavailable({ vendor, product }: { vendor: Vendor; product: Product }) {
  const others = (await liveShopProducts(vendor.id)).filter((p) => p.id !== product.id).slice(0, 6);
  const updating = product.status === "processing" || product.status === "needs_review";
  const name = vendor.business_name ?? "This shop";
  const wa = (vendor.whatsapp ?? vendor.phone).replace(/[^\d]/g, "");
  const msg = encodeURIComponent(`Hello ${name}, I'm interested in the ${product.name} I saw on SeeAm. Is it still available?`);

  return (
    <div className="relative min-h-full overflow-clip">
      <div className="spot -top-48 h-[560px] w-[760px]" aria-hidden="true" />
      <header className="relative mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2 sm:px-6">
        <Link href={`/v/${vendor.slug}`} className="flex min-w-0 items-center gap-2.5 text-ink-2 no-underline hover:text-ink">
          <ShopAvatar name={name} logo={storage.publicUrl(vendor.logo_path)} size={30} />
          <span className="truncate text-[14.5px] font-medium">{name}</span>
        </Link>
        <Logo size={21} />
      </header>

      <main className="relative mx-auto w-full max-w-5xl px-5 pb-14 sm:px-6">
        <section className="max-w-xl pt-12 sm:pt-16">
          <h1 className="cond text-[48px] sm:text-[60px]">{updating ? "This product is being updated" : "This product isn’t available"}</h1>
          <p className="mt-4 text-[16px] text-ink-2">
            {updating
              ? `${name} is updating the 3D view of the ${product.name}. Check back soon, or ask the seller about it.`
              : `${name} has taken the ${product.name} off their shop for now. Ask the seller if it’s coming back.`}
          </p>
          <div className="mt-7 flex flex-wrap gap-2.5">
            <a href={`https://wa.me/${wa}?text=${msg}`} target="_blank" rel="noopener" className="btn-brass">
              Ask the seller
            </a>
            <Link href={`/v/${vendor.slug}`} className="btn-out">
              See the shop
            </Link>
          </div>
        </section>

        {others.length > 0 && (
          <section className="mt-14 border-t border-line pt-5">
            <h2 className="text-[17px] font-semibold">More from {name}</h2>
            <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 md:grid-cols-3">
              {others.map((p) => (
                <li key={p.id}>
                  <Link href={`/p/${vendor.slug}/${p.slug}`} className="group block text-ink no-underline">
                    <div className="stage-floor relative aspect-square overflow-clip rounded-[var(--r-panel)] border border-line">
                      {p.poster_path ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={storage.publicUrl(p.poster_path)!} alt="" loading="lazy" className="h-full w-full object-contain p-3 transition-transform duration-300 group-hover:scale-[1.03]" />
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center text-[14px] text-ink-3">Tap to view in 3D</span>
                      )}
                    </div>
                    <p className="mt-2.5 leading-snug font-semibold">{p.name}</p>
                    {p.price_ngn != null && <p className="text-[14.5px] text-brass">{formatNaira(p.price_ngn)}</p>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
