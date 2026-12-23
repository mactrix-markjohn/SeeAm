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
import { ModelStage } from "@/components/ModelStage";
import { Logo } from "@/components/Logo";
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

/** Remove the backgrounds again from the original photos (PU-4), replacing any earlier cut-outs. */
async function stripBackgrounds(form: FormData) {
  "use server";
  await requireAdmin();
  const id = String(form.get("product_id"));
  const detail = await productDetail(id);
  if (!detail) return;
  let error = "";
  for (const p of detail.photos) {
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
    .filter((j) => (!j.kind || j.kind === "listing") && j.status === "done")
    .sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
  const experiments = await experimentJobs(id);
  const rows = [
    ...(baseline ? [{ job: baseline, label: "Listing model", note: "The model made when the listing was created." }] : []),
    ...experiments.map((j) => ({ job: j, label: VARIANTS.find((v) => v.key === j.variant_key)?.label ?? j.variant_label?.replace(/\s*\(default\)$/, "") ?? "Variant", note: VARIANTS.find((v) => v.key === j.variant_key)?.note ?? "" })),
  ];
  const running = experiments.some((j) => ACTIVE.includes(j.status));
  const done = new Set(experiments.filter((j) => j.status !== "failed").map((j) => j.variant_key));
  const notRun = VARIANTS;

  const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

  return (
    <div className="min-h-full">
      {running && <ComparePoller productId={id} />}
      <header className="sticky top-0 z-20 border-b border-line bg-floor/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3 sm:px-6">
          <span className="flex items-center gap-3">
            <Logo href="/admin" size={22} />
            <span className="tag border border-line-strong text-ink-2">Admin</span>
          </span>
          <Link href={`/dashboard/products/${id}`} className="btn-quiet -mr-3">
            Listing page
          </Link>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl gap-6 px-5 pt-5 pb-16 sm:px-6">
        <Link href="/admin" className="btn-quiet -ml-3 min-h-10 justify-self-start">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
          Review queue
        </Link>
        <div>
          <h1 className="cond text-[42px] sm:text-[54px]">Compare models: {product.name}</h1>
          <p className="mt-3 max-w-[70ch] text-[15.5px] text-ink-2">
            Same photos, same optimiser, same size ({n(product.width_cm)} × {n(product.depth_cm)} × {n(product.height_cm)} cm). Turn each one
            and try it in a room, then pick the best.
          </p>
        </div>

        <PhotoStrip photos={detail.photos} open />
        {bgError && <p className="rounded-[var(--r)] bg-bad-soft px-4 py-3 text-[14.5px] text-bad">Background removal failed: {String(bgError)}</p>}
        {backgroundRemovalEnabled() && (
          <form action={stripBackgrounds}>
            <input type="hidden" name="product_id" value={id} />
            <button className="btn-out">{detail.photos.some((p) => p.cutout_path) ? "Remove photo backgrounds again" : "Remove photo backgrounds"} (about $0.01 each)</button>
          </form>
        )}

        {notRun.length > 0 && (
          <form action={run} className="panel grid gap-3 p-5">
            <input type="hidden" name="product_id" value={id} />
            <p className="text-[17px] font-semibold">Models to run</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {notRun.map((v) => (
                <label key={v.key} className="flex cursor-pointer items-start gap-3 rounded-[var(--r)] border border-line p-3 hover:border-line-strong has-[:checked]:border-brass/60">
                  <input type="checkbox" name="variant" value={v.key} defaultChecked={!done.has(v.key)} className="mt-1 h-5 w-5 accent-[var(--brass-fill)]" />
                  <span>
                    <span className="font-semibold">{v.label}</span>
                    <span className="block text-[13.5px] text-brass">
                      {v.price}
                      {done.has(v.key) ? <span className="text-ink-3">, already run</span> : null}
                    </span>
                    <span className="mt-0.5 block text-[13.5px] text-ink-2">{v.note}</span>
                  </span>
                </label>
              ))}
            </div>
            <button className="btn-brass justify-self-start">Run the selected models</button>
            <p className="text-[14px] text-ink-3">Each one is a separate paid job. Results appear here in about 2 to 20 minutes, depending on the engine.</p>
          </form>
        )}

        {!running && rows.length > 0 && (
          <form action={reoptimiseAll}>
            <input type="hidden" name="product_id" value={id} />
            <button className="btn-out">Run the optimiser again on all results (free)</button>
          </form>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {rows.map(({ job, label, note }) => {
            const report = job.scale_report ? (JSON.parse(job.scale_report) as ScaleReport) : null;
            const isCurrent = product.current_job_id === job.id;
            const [w, h, d] = report?.finalSizeCm ?? [product.width_cm, product.height_cm, product.depth_cm];
            return (
              <article key={job.id} className={`panel grid content-start gap-4 p-4 ${isCurrent ? "border-brass/50" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[18px] font-semibold">{label}</h2>
                    <p className="text-[14px] text-ink-2">{note}</p>
                  </div>
                  {isCurrent && <span className="tag shrink-0 bg-brass-soft text-brass">In use</span>}
                </div>

                {job.status === "done" && job.optimised_glb_path ? (
                  <ModelStage
                    src={storage.publicUrl(job.optimised_glb_path)!}
                    poster={storage.publicUrl(job.poster_path)}
                    alt={label}
                    size={{ w, h, d }}
                    modelBytes={job.file_size}
                    eager
                    className="overflow-clip rounded-[var(--r)]"
                  />
                ) : job.status === "failed" ? (
                  <div className="flex aspect-square items-center justify-center rounded-[var(--r)] bg-bad-soft p-4 text-center text-[14px] text-bad">{job.error}</div>
                ) : (
                  <div className="stage-floor flex aspect-square flex-col items-center justify-center gap-4 rounded-[var(--r)]">
                    <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-line-strong border-t-brass" aria-hidden="true" />
                    <p className="text-[14.5px] text-ink-2">
                      {job.status === "optimising" ? "Optimising" : `${job.provider === "fal" ? "fal.ai" : "Tripo"} is building it, ${job.progress ?? 0}%`}
                    </p>
                  </div>
                )}

                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1.5 border-t border-line pt-3 text-[14px]">
                  <dt className="text-ink-3">Cost</dt>
                  <dd>
                    {job.credit_cost != null
                      ? `${job.credit_cost} Tripo credits`
                      : job.cost_usd != null
                        ? `About $${job.cost_usd.toFixed(2)} (${job.provider})`
                        : "None"}
                  </dd>
                  <dt className="text-ink-3">Photos used</dt>
                  <dd>{job.settings?.includes('"used_cutouts":true') ? "Background removed" : "Original"}</dd>
                  <dt className="text-ink-3">File size</dt>
                  <dd>{job.file_size ? `${(job.file_size / 1048576).toFixed(2)} MB` : "None"}</dd>
                  <dt className="text-ink-3">Faces</dt>
                  <dd>{job.face_count?.toLocaleString() ?? "None"}</dd>
                  <dt className="text-ink-3">Size in the room</dt>
                  <dd>{report ? `${report.finalSizeCm.join(" × ")} cm, ${report.mode}` : "None"}</dd>
                </dl>

                {job.status === "done" && !isCurrent && (
                  <form action={adopt}>
                    <input type="hidden" name="product_id" value={id} />
                    <input type="hidden" name="job_id" value={job.id} />
                    <button className="btn-out w-full">Use this one for the listing</button>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
