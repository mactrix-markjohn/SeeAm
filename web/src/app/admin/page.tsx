import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentVendor } from "@/lib/auth";
import { addCredits } from "@/lib/credits";
import { col, fdb, getById, list, nowIso, type ModelJob, type Product, type Vendor } from "@/lib/db";
import { advanceActiveJobs, maybeGoLive, reoptimise, setProduct } from "@/lib/pipeline";
import { generationProvider } from "@/lib/tripo";
import { storage } from "@/lib/storage";
import { categoryById } from "@/lib/categories";
import { formatDims } from "@/lib/util";
import { Logo } from "@/components/Logo";
import { ProductViewer } from "@/components/ProductViewer";
import type { ScaleReport } from "@/lib/optimize";

type QueueRow = Product &
  Omit<ModelJob, "id" | "status" | "product_id" | "created_at" | "updated_at"> &
  Pick<Vendor, "business_name"> & { job_id: string; job_status: string };

async function requireAdmin() {
  const v = await currentVendor();
  if (!v) redirect("/login");
  if (!v.is_admin) notFound();
  return v;
}

async function review(form: FormData) {
  "use server";
  await requireAdmin();
  const id = String(form.get("product_id"));
  const action = String(form.get("action"));
  const note = String(form.get("note") ?? "").trim();
  const p = await getById<Product>(col.products(), id);
  if (!p) return;

  if (action === "approve") {
    await setProduct(id, { admin_approved: 1 });
    await maybeGoLive(id);
  } else if (action === "reshoot") {
    // Credit stays reserved, so the vendor's next generation is free.
    await setProduct(id, { status: "draft", reject_reason: note || "Please retake the photos following the tips." });
  } else if (action === "reject" || action === "reject_refund") {
    await fdb().runTransaction(async (t) => {
      const fields: Partial<Product> = {
        status: "rejected",
        reject_reason: note || "This product can’t be made into a good 3D model.",
        updated_at: nowIso(),
      };
      if (action === "reject_refund" && p.credit_state === "reserved") {
        await addCredits(p.vendor_id, 1, "refund:admin", id, t);
        fields.credit_state = "refunded";
      }
      t.update(col.products().doc(id), fields);
    });
  } else if (action === "reoptimise" && p.current_job_id) {
    await reoptimise(p.current_job_id);
  } else if (action === "rotate" && p.current_job_id) {
    await setProduct(id, { turn_deg: ((p.turn_deg ?? 0) + 90) % 360 });
    await reoptimise(p.current_job_id);
  } else if (action === "unpublish") {
    await setProduct(id, { status: "needs_review", admin_approved: 0, reject_reason: note || null });
  }
  revalidatePath("/admin");
}

export default async function AdminPage() {
  await requireAdmin();
  // Move along any jobs still in progress (nobody may be watching them).
  await advanceActiveJobs(3).catch((e) => console.error("[admin] advance failed", e));

  const [vendors, products, jobs, payments, stats] = await Promise.all([
    list<Vendor>(col.vendors()),
    list<Product>(col.products()),
    list<ModelJob>(col.jobs()),
    list<{ status: string; amount_ngn: number }>(col.payments()),
    list<Record<string, number>>(col.stats()),
  ]);
  const vendorById = new Map(vendors.map((v) => [v.id, v]));
  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const queue: QueueRow[] = products
    .filter((p) => p.status === "needs_review")
    .sort((a, b) => b.vendor_approved - a.vendor_approved || a.updated_at.localeCompare(b.updated_at))
    .map((p) => {
      const j = p.current_job_id ? jobById.get(p.current_job_id) : undefined;
      const { id: jobId, status: jobStatus, product_id: _pid, created_at: _c, updated_at: _u, ...jobRest } =
        j ?? ({} as ModelJob);
      void _pid; void _c; void _u;
      return {
        ...(jobRest as Omit<ModelJob, "id" | "status" | "product_id" | "created_at" | "updated_at">),
        ...p,
        business_name: vendorById.get(p.vendor_id)?.business_name ?? null,
        job_id: jobId,
        job_status: jobStatus,
      };
    });

  const tripo = await generationProvider
    .getBalance()
    .then((b) => `${b.balance.toLocaleString()} left`)
    .catch((e: Error) => `Error: ${e.message.slice(0, 60)}`);
  const sum = (k: string) => stats.reduce((n, r) => n + Number(r[k] ?? 0), 0);
  const totals = {
    vendors: vendors.length,
    live: products.filter((p) => p.status === "live").length,
    jobs: jobs.length,
    failed: jobs.filter((j) => j.status === "failed").length,
    tripo_credits: jobs.reduce((n, j) => n + (j.credit_cost ?? 0), 0),
    revenue: payments.filter((p) => p.status === "successful").reduce((n, p) => n + p.amount_ngn, 0),
    views: sum("view"),
    wa: sum("whatsapp_tap"),
  };
  const productName = new Map(products.map((p) => [p.id, p.name]));
  const recentFailures = jobs
    .filter((j) => j.status === "failed")
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 10)
    .map((j) => ({ id: j.id, error: j.error ?? "", updated_at: j.updated_at, name: productName.get(j.product_id) ?? "?" }));

  const stat = (label: string, value: string | number) => (
    <div className="card p-4">
      <p className="hint">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-5 py-6">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/dashboard" className="btn-secondary">Vendor dashboard</Link>
      </header>
      <h1 className="text-2xl font-bold">Review queue <span className="text-muted">({queue.length})</span></h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stat("Vendors", totals.vendors)}
        {stat("Live listings", totals.live)}
        {stat("Tripo balance", tripo)}
        {stat("Tripo credits used", totals.tripo_credits)}
        {stat("Tripo credits / job", totals.jobs ? Math.round(totals.tripo_credits / totals.jobs) : "–")}
        {stat("Revenue", `₦${totals.revenue.toLocaleString()}`)}
        {stat("Failed jobs", `${totals.failed} / ${totals.jobs}`)}
        {stat("Page views", totals.views)}
        {stat("WhatsApp taps", totals.wa)}
      </div>

      {queue.length === 0 && <p className="card p-8 text-center text-muted">Nothing to review.</p>}

      {queue.map((q) => {
        const report = q.scale_report ? (JSON.parse(q.scale_report) as ScaleReport) : null;
        const flags = q.flags ? (JSON.parse(q.flags) as string[]) : [];
        const modelUrl = storage.publicUrl(q.optimised_glb_path);
        return (
          <article key={q.id} className="card grid gap-5 p-5 md:grid-cols-[360px_1fr]">
            <div>
              {modelUrl ? (
                <ProductViewer
                  src={modelUrl}
                  poster={storage.publicUrl(q.poster_path)}
                  alt={q.name}
                  modelBytes={q.file_size}
                  eager
                  capturePosterUrl={!q.poster_rendered && q.job_status === "done" ? `/api/products/${q.id}/poster` : undefined}
                />
              ) : (
                <div className="flex aspect-square items-center justify-center rounded-2xl bg-[#fbeceb] p-4 text-center text-sm text-danger">
                  Optimisation failed: {q.error}
                </div>
              )}
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <h2 className="text-lg font-semibold">{q.name}</h2>
                <p className="text-muted">
                  {q.business_name} · {categoryById(q.category).label} · {formatDims(q.height_cm, q.width_cm, q.depth_cm)}
                </p>
                <p className="mt-1">{q.vendor_approved ? "✅ Vendor approved" : "⏳ Waiting for vendor approval"}</p>
              </div>
              {flags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {flags.map((f) => <span key={f} className="rounded-full bg-warn-soft px-2.5 py-0.5 text-xs font-semibold text-[#8a5a00]">{f.replace(/_/g, " ")}</span>)}
                </div>
              )}
              {report && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                  <dt className="text-muted">Entered (W×H×D)</dt><dd>{report.targetCm.join(" × ")} cm</dd>
                  <dt className="text-muted">In AR</dt><dd>{report.finalSizeCm.join(" × ")} cm ({report.mode})</dd>
                  <dt className="text-muted">Axis deviation</dt><dd>{report.deviation.map((d) => `${Math.round(d * 100)}%`).join(" / ")}</dd>
                  <dt className="text-muted">File / faces</dt><dd>{q.file_size ? (q.file_size / 1048576).toFixed(2) : "–"} MB · {q.face_count?.toLocaleString() ?? "–"}</dd>
                  <dt className="text-muted">Tripo</dt><dd>{q.provider_model} · {q.credit_cost ?? "?"} credits · <span className="font-mono text-xs">{q.provider_task_id}</span></dd>
                </dl>
              )}
              <form action={review} className="space-y-2 border-t border-line pt-3">
                <input type="hidden" name="product_id" value={q.id} />
                <textarea name="note" className="input min-h-16 py-2" placeholder="Note to vendor (reason or reshoot tips)" />
                <div className="flex flex-wrap gap-2">
                  <button name="action" value="approve" className="btn-primary">Approve</button>
                  <button name="action" value="reshoot" className="btn-secondary">Ask for reshoot (free retry)</button>
                  <button name="action" value="reject_refund" className="btn-danger">Reject + refund</button>
                  <button name="action" value="reject" className="btn-danger">Reject</button>
                  <Link href={`/admin/compare/${q.id}`} className="btn-secondary">Compare Tripo models</Link>
                  {q.raw_glb_path && <button name="action" value="rotate" className="btn-secondary">Rotate 90° ↻</button>}
                  {q.raw_glb_path && <button name="action" value="reoptimise" className="btn-secondary">Re-run optimiser</button>}
                </div>
              </form>
            </div>
          </article>
        );
      })}

      {recentFailures.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-2 font-semibold">Recent failed jobs</h2>
          <ul className="space-y-1 text-sm">
            {recentFailures.map((f) => (
              <li key={f.id}><span className="font-medium">{f.name}</span> <span className="text-muted">· {f.updated_at} · {f.error}</span></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
