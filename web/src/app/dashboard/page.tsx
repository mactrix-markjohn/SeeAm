import Link from "next/link";
import { currentVendor } from "@/lib/auth";
import { STATUS_LABEL, vendorProducts } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { StatusBadge } from "@/components/StatusBadge";
import { formatNaira } from "@/lib/util";

export default async function Dashboard() {
  const vendor = (await currentVendor())!;
  const products = await vendorProducts(vendor.id);

  return (
    <div className="space-y-6">
      {!vendor.business_name && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-accent bg-warn-soft p-4">
          <p>Add your business name and WhatsApp number so customers can reach you.</p>
          <Link href="/dashboard/profile" className="btn-secondary">Complete profile</Link>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Your products</h1>
          <p className="hint">{products.length} listing{products.length === 1 ? "" : "s"}</p>
        </div>
        <div className="flex gap-2">
          {vendor.slug && products.some((p) => p.status === "live") && (
            <Link href={`/v/${vendor.slug}`} className="btn-secondary">Your storefront</Link>
          )}
          <Link href="/dashboard/products/new" className="btn-primary">+ New listing</Link>
        </div>
      </div>

      {products.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="text-lg font-semibold">No products yet</p>
          <p className="hint mt-1">Start with one product you sell often. It takes about 5 minutes.</p>
          <Link href="/dashboard/products/new" className="btn-primary mt-5">Create your first listing</Link>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <li key={p.id}>
              <Link href={`/dashboard/products/${p.id}`} className="card block overflow-hidden hover:border-brand/40">
                <div className="flex aspect-square items-center justify-center bg-[#efece5]">
                  {p.poster_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={storage.publicUrl(p.poster_path)!} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="hint">{STATUS_LABEL[p.status]}</span>
                  )}
                </div>
                <div className="space-y-1 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{p.name}</p>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="hint">
                    {formatNaira(p.price_ngn)}
                    {p.price_ngn ? " · " : ""}
                    {p.views} view{p.views === 1 ? "" : "s"}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
