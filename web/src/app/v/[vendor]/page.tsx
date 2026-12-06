import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { col, getById, list, type ModelJob, type Product } from "@/lib/db";
import { vendorBySlug } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { formatNaira } from "@/lib/util";

type Props = PageProps<"/v/[vendor]">;

async function load(slug: string) {
  const vendor = await vendorBySlug(slug);
  if (!vendor) return null;
  const live = (await list<Product>(col.products().where("vendor_id", "==", vendor.id)))
    .filter((p) => p.status === "live")
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const products = await Promise.all(
    live.map(async (p) => ({ ...p, poster_path: (await getById<ModelJob>(col.jobs(), p.current_job_id))?.poster_path ?? null })),
  );
  return { vendor, products };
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
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
      <header className="mb-6 flex items-center gap-3">
        {vendor.logo_path && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={storage.publicUrl(vendor.logo_path)!} alt="" className="h-14 w-14 rounded-full border border-line object-cover" />
        )}
        <div>
          <h1 className="text-2xl font-bold">{vendor.business_name}</h1>
          <p className="hint">
            {vendor.city}
            {vendor.instagram && (
              <> · <a className="underline" href={`https://instagram.com/${vendor.instagram}`} target="_blank" rel="noopener">@{vendor.instagram}</a></>
            )}
          </p>
        </div>
      </header>
      {products.length === 0 ? (
        <p className="hint">No products yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {products.map((p) => (
            <li key={p.id}>
              <Link href={`/p/${vendor.slug}/${p.slug}`} className="card block overflow-hidden">
                <div className="aspect-square bg-[#efece5]">
                  {p.poster_path && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={storage.publicUrl(p.poster_path)!} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="p-3">
                  <p className="font-medium leading-snug">{p.name}</p>
                  {p.price_ngn != null && <p className="text-sm text-muted">{formatNaira(p.price_ngn)}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <footer className="mt-10 text-center text-sm text-muted">
        3D view by <Link href="/" className="font-medium text-brand">SeeAm</Link>
      </footer>
    </main>
  );
}
