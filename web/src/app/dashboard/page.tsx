import Link from "next/link";
import { currentVendor } from "@/lib/auth";
import { vendorProducts } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { StatusBadge } from "@/components/StatusBadge";
import { formatNaira } from "@/lib/util";

const FILTERS = [
  ["all", "All"],
  ["live", "Live"],
  ["needs_review", "Needs review"],
  ["processing", "Processing"],
  ["draft", "Drafts"],
  ["hidden", "Hidden"],
  ["rejected", "Rejected"],
] as const;

export default async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  const vendor = (await currentVendor())!;
  const sp = await searchParams;
  const all = await vendorProducts(vendor.id);
  const filter = FILTERS.some(([k]) => k === sp.status) ? String(sp.status) : "all";
  const products = filter === "all" ? all : all.filter((p) => p.status === filter);
  const counts = Object.fromEntries(FILTERS.map(([k]) => [k, k === "all" ? all.length : all.filter((p) => p.status === k).length]));
  const live = all.filter((p) => p.status === "live");
  const totals = live.reduce((t, p) => ({ views: t.views + p.views, rooms: t.rooms + p.rooms, chats: t.chats + p.chats }), {
    views: 0,
    rooms: 0,
    chats: 0,
  });

  return (
    <div>
      {sp.saved === "profile" && (
        <p className="mb-5 rounded-[var(--r)] bg-ok-soft px-4 py-3 text-[14.5px] text-ok" role="status">
          Shop profile saved.
        </p>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="cond text-[46px] sm:text-[56px]">Your products</h1>
          {vendor.business_name && <p className="mt-2 text-[15px] text-ink-2">{vendor.business_name}</p>}
        </div>
        <div className="hidden gap-2.5 sm:flex">
          {vendor.slug && live.length > 0 && (
            <Link href={`/v/${vendor.slug}`} className="btn-out">
              Your shop page
            </Link>
          )}
          <Link href="/dashboard/products/new" className="btn-brass">
            New listing
          </Link>
        </div>
      </div>

      {live.length > 0 && (
        <dl className="mt-6 grid grid-cols-3 border-y border-line">
          {(
            [
              ["Views", totals.views],
              ["Room views", totals.rooms],
              ["WhatsApp chats", totals.chats],
            ] as const
          ).map(([label, v], i) => (
            <div key={label} className={`py-3.5 ${i ? "border-l border-line pl-4" : ""}`}>
              <dd className="figure text-[34px]">{v.toLocaleString("en-NG")}</dd>
              <dt className="mt-1 text-[13px] leading-tight text-ink-2">{label}</dt>
            </div>
          ))}
        </dl>
      )}

      <Link href="/dashboard/products/new" className="btn-brass mt-5 w-full sm:hidden">
        New listing
      </Link>

      {all.length > 0 && (
        <nav aria-label="Filter by status" className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {FILTERS.filter(([k]) => k === "all" || counts[k] > 0).map(([k, label]) => (
            <Link
              key={k}
              href={k === "all" ? "/dashboard" : `/dashboard?status=${k}`}
              aria-current={filter === k ? "page" : undefined}
              className={`tag min-h-10 shrink-0 border px-3.5 text-[14px] no-underline ${
                filter === k ? "border-brass bg-brass-soft text-ink" : "border-line-strong text-ink-2 hover:text-ink"
              }`}
            >
              {label}
              <span className={filter === k ? "text-brass" : "text-ink-3"}>{counts[k]}</span>
            </Link>
          ))}
        </nav>
      )}

      {all.length === 0 ? (
        <div className="stage-floor relative mt-6 overflow-clip rounded-[var(--r-panel)] border border-line px-6 pt-4 pb-8 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/home/table.webp" alt="" className="mx-auto w-[280px] brightness-[.94]" />
          <p className="cond mt-2 text-[34px]">Make your first 3D listing</p>
          <p className="mx-auto mt-2 max-w-[40ch] text-[15.5px] text-ink-2">Pick something you sell often. You need 2 to 4 photos and a tape measure.</p>
          <Link href="/dashboard/products/new" className="btn-brass mt-6">
            Start a listing
          </Link>
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 lg:grid-cols-3">
          {products.map((p) => (
            <li key={p.id}>
              <Link href={`/dashboard/products/${p.id}`} className="group block text-ink no-underline">
                <div className="stage-floor relative aspect-square overflow-clip rounded-[var(--r-panel)] border border-line transition-colors group-hover:border-line-strong">
                  {p.poster_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={storage.publicUrl(p.poster_path)!}
                      alt=""
                      className="h-full w-full object-contain p-3 transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center px-4 text-center text-[14px] text-ink-3">
                      {p.status === "processing" ? "Making the 3D model" : p.status === "live" || p.status === "needs_review" ? "Open to see it in 3D" : "No 3D model yet"}
                    </span>
                  )}
                  <span className="absolute top-2 left-2">
                    <StatusBadge status={p.status} />
                  </span>
                </div>
                <p className="mt-2.5 leading-snug font-semibold">{p.name}</p>
                <p className="text-[14px] text-ink-3">
                  {p.status === "live"
                    ? `${p.views.toLocaleString("en-NG")} ${p.views === 1 ? "view" : "views"}`
                    : formatNaira(p.price_ngn) || " "}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
