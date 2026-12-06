import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentVendor } from "@/lib/auth";
import { col, list, type ModelJob } from "@/lib/db";
import { adoptJob, experimentJobs, reoptimise, startExperiments } from "@/lib/pipeline";
import { productDetail } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { VARIANTS } from "@/lib/variants";
import { addCutout, backgroundRemovalEnabled } from "@/lib/cutout";
import { formatDims } from "@/lib/util";
import { ProductViewer } from "@/components/ProductViewer";
import type { ScaleReport } from "@/lib/optimize";
import { ComparePoller } from "./ComparePoller";
import { PhotoStrip } from "@/components/PhotoStrip";

async function requireAdmin() {
  const v = await currentVendor();
  if (!v) redirect("/login");
  if (!v.is_admin) notFound();
  return v;
}

async function run(form: FormData) {
  "use server";
  await requireAdmin();
  const id = String(form.get("product_id"));
  const keys = form.getAll("variant").map(String);
  if (keys.length) await startExperiments(id, keys);
  revalidatePath(`/admin/compare/${id}`);
}

async function adopt(form: FormData) {
  "use server";
  await requireAdmin();
  const id = String(form.get("product_id"));
  await adoptJob(id, String(form.get("job_id")));
  redirect(`/dashboard/products/${id}`);
}

/** PU-4 for photos uploaded before background removal existed. */
async function stripBackgrounds(form: FormData) {
  "use server";
  await requireAdmin();
  const id = String(form.get("product_id"));
  const detail = await productDetail(id);
  if (!detail) return;
  let error = "";
  for (const p of detail.photos) {
    if (p.cutout_path) continue;
    const r = await addCutout(p, detail.product.vendor_id);
    if (r.error) error = r.error;
  }
  revalidatePath(`/admin/compare/${id}`);
  if (error) redirect(`/admin/compare/${id}?bg_error=${encodeURIComponent(error.slice(0, 200))}`);
}

/** Re-run the optimiser on every stored raw model (free: no new Tripo jobs). */
async function reoptimiseAll(form: FormData) {
  "use server";
  await requireAdmin();
  const id = String(form.get("product_id"));
  const jobs = await list<ModelJob>(col.jobs().where("product_id", "==", id));
  for (const j of jobs) if (j.raw_glb_path && j.status !== "generating") await reoptimise(j.id);
  revalidatePath(`/admin/compare/${id}`);
}

const ACTIVE = ["queued", "generating", "optimising"];

export default async function ComparePage({ params, searchParams }: PageProps<"/admin/compare/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const bgError = (await searchParams).bg_error;
  const detail = await productDetail(id);
  if (!detail) notFound();
  const { product } = detail;

  const all = await list<ModelJob>(col.jobs().where("product_id", "==", id));
  const baseline = all
    .filter((j) => j.kind !== "experiment" && j.status === "done")
    .sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
  const experiments = await experimentJobs(id);
  const rows = [
    ...(baseline ? [{ job: baseline, label: "Listing model", note: "The model made when the listing was created." }] : []),
    ...experiments.map((j) => ({ job: j, label: j.variant_label ?? "Variant", note: VARIANTS.find((v) => v.key === j.variant_key)?.note ?? "" })),
  ];
  const running = experiments.some((j) => ACTIVE.includes(j.status));
  const done = new Set(experiments.filter((j) => j.status !== "failed").map((j) => j.variant_key));
  const notRun = VARIANTS;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-5 py-6">
      {running && <ComparePoller productId={id} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin" className="hint hover:underline">← Admin</Link>
        <Link href={`/dashboard/products/${id}`} className="hint hover:underline">Listing page →</Link>
      </div>
      <div>
        <h1 className="text-2xl font-bold">Compare Tripo models: {product.name}</h1>
        <p className="hint">
          Same photos, same optimiser, same size ({formatDims(product.height_cm, product.width_cm, product.depth_cm)}). Spin each one and
          try it in AR, then pick the best.
        </p>
      </div>

      <PhotoStrip photos={detail.photos} open />
      {bgError && <p className="rounded-xl bg-[#fbeceb] p-3 text-sm text-danger">Background removal failed: {String(bgError)}</p>}
      {backgroundRemovalEnabled() && detail.photos.some((p) => !p.cutout_path) && (
        <form action={stripBackgrounds}>
          <input type="hidden" name="product_id" value={id} />
          <button className="btn-secondary">Remove photo backgrounds (about $0.01 each)</button>
        </form>
      )}

      {notRun.length > 0 && (
        <form action={run} className="card space-y-3 p-5">
          <input type="hidden" name="product_id" value={id} />
          <p className="font-semibold">Run settings</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {notRun.map((v) => (
              <label key={v.key} className="flex items-start gap-3 rounded-xl border border-line p-3">
                <input type="checkbox" name="variant" value={v.key} defaultChecked={!done.has(v.key)} className="mt-1 h-5 w-5 accent-[var(--brand)]" />
                <span>
                  <span className="font-medium">{v.label}</span>{" "}
                  <span className="text-sm text-muted">· {v.price}{done.has(v.key) ? " · already run" : ""}</span>
                  <span className="block text-sm text-muted">{v.note}</span>
                </span>
              </label>
            ))}
          </div>
          <button className="btn-primary">Send to Tripo</button>
          <p className="hint">Each setting is a separate paid Tripo job. Results appear here in about 2–5 minutes.</p>
        </form>
      )}

      {!running && rows.length > 0 && (
        <form action={reoptimiseAll}>
          <input type="hidden" name="product_id" value={id} />
          <button className="btn-secondary">Re-run optimiser on all results (free)</button>
        </form>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {rows.map(({ job, label, note }) => {
          const report = job.scale_report ? (JSON.parse(job.scale_report) as ScaleReport) : null;
          const isCurrent = product.current_job_id === job.id;
          return (
            <article key={job.id} className="card space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{label}</h2>
                  <p className="text-sm text-muted">{note}</p>
                </div>
                {isCurrent && <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand">In use</span>}
              </div>

              {job.status === "done" && job.optimised_glb_path ? (
                <ProductViewer src={storage.publicUrl(job.optimised_glb_path)!} poster={storage.publicUrl(job.poster_path)} alt={label} modelBytes={job.file_size} eager />
              ) : job.status === "failed" ? (
                <div className="flex aspect-square items-center justify-center rounded-2xl bg-[#fbeceb] p-4 text-center text-sm text-danger">{job.error}</div>
              ) : (
                <div className="flex aspect-square flex-col items-center justify-center gap-3 rounded-2xl bg-[#efece5]">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-soft border-t-brand" />
                  <p className="text-sm">{job.status === "optimising" ? "Optimising…" : `${job.provider === "fal" ? "fal.ai" : "Tripo"} is building it… ${job.progress ?? 0}%`}</p>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-muted">Cost</dt>
                <dd>
                  {job.credit_cost != null
                    ? `${job.credit_cost} Tripo credits`
                    : job.cost_usd != null
                      ? `~$${job.cost_usd.toFixed(2)} (${job.provider})`
                      : "–"}
                </dd>
                <dt className="text-muted">Photos used</dt>
                <dd>{job.settings?.includes('"used_cutouts":true') ? "background removed" : "original"}</dd>
                <dt className="text-muted">File size</dt><dd>{job.file_size ? `${(job.file_size / 1048576).toFixed(2)} MB` : "–"}</dd>
                <dt className="text-muted">Faces</dt><dd>{job.face_count?.toLocaleString() ?? "–"}</dd>
                <dt className="text-muted">Size in AR</dt><dd>{report ? `${report.finalSizeCm.join(" × ")} cm (${report.mode})` : "–"}</dd>
              </dl>

              {job.status === "done" && !isCurrent && (
                <form action={adopt}>
                  <input type="hidden" name="product_id" value={id} />
                  <input type="hidden" name="job_id" value={job.id} />
                  <button className="btn-secondary w-full">Use this one for the listing</button>
                </form>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
