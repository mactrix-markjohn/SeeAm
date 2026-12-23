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

  // What the vendor should do next, most urgent first.
  const todo: { key: string; title: string; body: string; href: string; action: string; img: string | null }[] = [];
  const img = (p: (typeof all)[number]) => storage.publicUrl(p.poster_path ?? p.photo_path);
  for (const p of all) {
    if (p.status === "needs_review" && !p.vendor_approved)
      todo.push({ key: p.id, title: `Check the ${p.name} model`, body: "Turn it around and approve it, so buyers can see it.", href: `/dashboard/products/${p.id}`, action: "Check it", img: img(p) });
    else if (p.status === "draft" && p.credit_state === "reserved")
      todo.push({ key: p.id, title: `New photos for the ${p.name}`, body: "We need clearer photos. Making the new model is free.", href: `/dashboard/products/${p.id}/photos`, action: "Upload photos", img: img(p) });
    else if (p.status === "draft")
      todo.push({ key: p.id, title: `Finish the ${p.name}`, body: "Its photos and size are saved. Make the 3D model when you’re ready.", href: `/dashboard/products/${p.id}`, action: "Continue", img: img(p) });
  }
  if (vendor.credit_balance === 0)
    todo.push(
      vendor.trial
        ? { key: "credits", title: "You’ve used your free tries", body: "Tell us what you think in the WhatsApp group.", href: "/dashboard/credits", action: "See how", img: null }
        : { key: "credits", title: "You have no credits left", body: "Buy a credit to make your next 3D listing.", href: "/dashboard/credits", action: "Buy credits", img: null },
    );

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

      {todo.length > 0 && (
        <section className="panel mt-6 overflow-clip" aria-labelledby="todo-title">
          <h2 id="todo-title" className="border-b border-line px-5 py-3 text-[15px] font-semibold">
            Needs your attention <span className="text-ink-3">{todo.length}</span>
          </h2>
          <ul>
            {todo.slice(0, 4).map((t) => (
              <li key={t.key} className="flex items-center gap-4 border-b border-line px-5 py-3 last:border-b-0">
                <span className="stage-floor flex h-12 w-12 shrink-0 items-center justify-center overflow-clip rounded-[var(--r)] border border-line">
                  {t.img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={t.img} alt="" className="h-full w-full object-contain p-1" />
                  ) : (
                    <span className="figure text-[20px] text-brass">0</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block leading-snug font-semibold sm:truncate">{t.title}</span>
                  <span className="mt-0.5 block text-[14px] leading-snug text-ink-2 sm:truncate">{t.body}</span>
                </span>
                <Link href={t.href} className="btn-out min-h-10 shrink-0 px-4 text-[14px]">
                  {t.action}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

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
                  ) : p.photo_path ? (
                    // The vendor's own front photo until the 3D model exists.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={storage.publicUrl(p.photo_path)!} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center px-4 text-center text-[14px] text-ink-3">No photos yet</span>
                  )}
                  {p.status === "processing" && (
                    <span className="absolute inset-x-0 bottom-0 bg-floor/85 px-3 py-2 backdrop-blur-sm">
                      <span className="flex items-center gap-2 text-[13px] font-medium">
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-line-strong border-t-brass" aria-hidden="true" />
                        Making the 3D model
                      </span>
                      <span className="mt-1.5 block h-[3px] overflow-hidden rounded-full bg-line">
                        <span className="block h-full bg-brass-fill" style={{ width: `${Math.max(6, p.job_progress ?? 0)}%` }} />
                      </span>
                    </span>
                  )}
                  <span className="absolute top-2 left-2">
                    <StatusBadge status={p.status} />
                  </span>
                </div>
                <p className="mt-2.5 leading-snug font-semibold">{p.name}</p>
                <p className="text-[13.5px] text-ink-3">
                  {[p.width_cm, p.depth_cm, p.height_cm].map((v) => (Number.isInteger(v) ? v : v.toFixed(1))).join(" × ")} cm
                  {p.price_ngn != null ? <span className="ml-2 text-ink-2">{formatNaira(p.price_ngn)}</span> : null}
                </p>
                {p.status === "live" && (
                  <p className="text-[13.5px] text-ink-3">
                    {p.views.toLocaleString("en-NG")} {p.views === 1 ? "view" : "views"}, {p.chats.toLocaleString("en-NG")} {p.chats === 1 ? "chat" : "chats"}
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
