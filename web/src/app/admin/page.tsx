import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentVendor } from "@/lib/auth";
import { addCredits } from "@/lib/credits";
import { col, fdb, getById, list, nowIso, type ModelJob, type Product, type Vendor } from "@/lib/db";
import { advanceActiveJobs, maybeGoLive, reoptimise, setProduct } from "@/lib/pipeline";
import { generationProvider } from "@/lib/tripo";
import { storage } from "@/lib/storage";
import { trialSummary } from "@/lib/trial";
import { categoryById } from "@/lib/categories";
import { Logo } from "@/components/Logo";
import { ModelStage } from "@/components/ModelStage";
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
  const trial = await trialSummary();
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

  const stats3: [string, string | number][] = [
    ["Vendors", totals.vendors],
    ["Live listings", totals.live],
    ["Free tries used", `${trial.used} of ${trial.total}${trial.paused ? ", paused" : ""}`],
    ["fal.ai balance", trial.balance === null ? "Unknown" : `$${trial.balance.toFixed(2)}`],
    ["Tripo balance", tripo],
    ["Tripo credits used", totals.tripo_credits],
    ["Tripo credits per job", totals.jobs ? Math.round(totals.tripo_credits / totals.jobs) : "None"],
    ["Revenue", `₦${totals.revenue.toLocaleString()}`],
    ["Failed jobs", `${totals.failed} of ${totals.jobs}`],
    ["Page views", totals.views],
    ["WhatsApp chats", totals.wa],
  ];

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-20 border-b border-line bg-floor/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3 sm:px-6">
          <span className="flex items-center gap-3">
            <Logo href="/admin" size={22} />
            <span className="tag border border-line-strong text-ink-2">Admin</span>
          </span>
          <Link href="/dashboard" className="btn-quiet -mr-3">
            Vendor dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-5 pt-7 pb-16 sm:px-6">
        <h1 className="cond text-[46px] sm:text-[56px]">
          Review queue <span className="text-ink-3">{queue.length}</span>
        </h1>

        <dl className="mt-6 grid grid-cols-2 border-t border-l border-line sm:grid-cols-3 lg:grid-cols-5">
          {stats3.map(([label, value]) => (
            <div key={label} className="border-r border-b border-line px-4 py-3">
              <dd className="figure truncate text-[28px]">{value}</dd>
              <dt className="mt-1 text-[13px] text-ink-2">{label}</dt>
            </div>
          ))}
        </dl>

        {queue.length === 0 && <p className="panel mt-6 px-5 py-8 text-center text-ink-2">Nothing to review.</p>}

        <div className="mt-6 grid gap-4">
          {queue.map((q) => {
            const report = q.scale_report ? (JSON.parse(q.scale_report) as ScaleReport) : null;
            const flags = q.flags ? (JSON.parse(q.flags) as string[]) : [];
            const modelUrl = storage.publicUrl(q.optimised_glb_path);
            const [w, h, d] = report?.finalSizeCm ?? [q.width_cm, q.height_cm, q.depth_cm];
            return (
              <article key={q.id} className="panel grid gap-6 p-4 sm:p-5 md:grid-cols-[360px_minmax(0,1fr)]">
                <div>
                  {modelUrl ? (
                    <ModelStage
                      src={modelUrl}
                      poster={storage.publicUrl(q.poster_path)}
                      alt={q.name}
                      size={{ w, h, d }}
                      modelBytes={q.file_size}
                      eager
                      capturePosterUrl={!q.poster_rendered && q.job_status === "done" ? `/api/products/${q.id}/poster` : undefined}
                      className="overflow-clip rounded-[var(--r)]"
                    />
                  ) : (
                    <div className="flex aspect-square items-center justify-center rounded-[var(--r)] bg-bad-soft p-4 text-center text-[14px] text-bad">
                      The optimiser failed: {q.error}
                    </div>
                  )}
                </div>
                <div className="min-w-0 text-[14.5px]">
                  <h2 className="cond text-[34px]">{q.name}</h2>
                  <p className="mt-1.5 text-ink-2">
                    {q.business_name}, {categoryById(q.category).label}
                  </p>
                  <p className={`mt-2 tag ${q.vendor_approved ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>
                    {q.vendor_approved ? "Vendor approved" : "Waiting for the vendor to approve"}
                  </p>
                  {flags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {flags.map((f) => (
                        <span key={f} className="tag bg-warn-soft text-warn">
                          {f.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  )}
                  {report && (
                    <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1.5 border-t border-line pt-3">
                      <dt className="text-ink-3">Entered (W × H × D)</dt>
                      <dd>{report.targetCm.join(" × ")} cm</dd>
                      <dt className="text-ink-3">In the room</dt>
                      <dd>
                        {report.finalSizeCm.join(" × ")} cm, {report.mode}
                      </dd>
                      <dt className="text-ink-3">Axis deviation</dt>
                      <dd>{report.deviation.map((d) => `${Math.round(d * 100)}%`).join(" / ")}</dd>
                      <dt className="text-ink-3">File, faces</dt>
                      <dd>
                        {q.file_size ? (q.file_size / 1048576).toFixed(2) : "None"} MB, {q.face_count?.toLocaleString() ?? "None"}
                      </dd>
                      <dt className="text-ink-3">Model</dt>
                      <dd className="break-words">
                        {q.provider_model}, {q.credit_cost ?? "?"} credits, <span className="font-mono text-[12.5px] text-ink-3">{q.provider_task_id}</span>
                      </dd>
                    </dl>
                  )}
                  <form action={review} className="mt-4 grid gap-2.5 border-t border-line pt-4">
                    <input type="hidden" name="product_id" value={q.id} />
                    <label className="sr-only" htmlFor={`note-${q.id}`}>
                      Note to the vendor
                    </label>
                    <textarea id={`note-${q.id}`} name="note" className="field min-h-20 py-3 text-[15px]" placeholder="Note to the vendor: the reason, or tips for new photos" />
                    <div className="flex flex-wrap gap-2">
                      <button name="action" value="approve" className="btn-brass min-h-11 text-[15px]">
                        Approve
                      </button>
                      <button name="action" value="reshoot" className="btn-out min-h-11 text-[15px]">
                        Ask for new photos (free retry)
                      </button>
                      <Link href={`/admin/compare/${q.id}`} className="btn-out min-h-11 text-[15px]">
                        Compare models
                      </Link>
                      {q.raw_glb_path && (
                        <button name="action" value="rotate" className="btn-out min-h-11 text-[15px]">
                          Turn 90°
                        </button>
                      )}
                      {q.raw_glb_path && (
                        <button name="action" value="reoptimise" className="btn-out min-h-11 text-[15px]">
                          Run the optimiser again
                        </button>
                      )}
                      <button name="action" value="reject_refund" className="btn-danger min-h-11 text-[15px]">
                        Reject and refund
                      </button>
                      <button name="action" value="reject" className="btn-danger min-h-11 text-[15px]">
                        Reject
                      </button>
                    </div>
                  </form>
                </div>
              </article>
            );
          })}
        </div>

        {recentFailures.length > 0 && (
          <section className="mt-10">
            <h2 className="text-[19px] font-semibold">Recent failed jobs</h2>
            <ul className="mt-3 border-t border-line text-[14px]">
              {recentFailures.map((f) => (
                <li key={f.id} className="border-b border-line py-2.5">
                  <span className="font-semibold">{f.name}</span>
                  <span className="block text-ink-3">
                    {f.updated_at.slice(0, 16).replace("T", " ")}: {f.error}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
