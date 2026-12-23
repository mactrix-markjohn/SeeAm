import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { currentVendor } from "@/lib/auth";
import { ANGLES, categoryById } from "@/lib/categories";
import { freeRemakes, maxVersions } from "@/lib/trial";
import { baseUrl } from "@/lib/url";
import { productDetail, productStats, productUrl } from "@/lib/queries";
import { config } from "@/lib/config";
import { listingVersions } from "@/lib/pipeline";
import type { ModelJob } from "@/lib/db";
import { storage } from "@/lib/storage";
import { formatNaira } from "@/lib/util";
import { StatusBadge } from "@/components/StatusBadge";
import { PhotoStrip } from "@/components/PhotoStrip";
import { ModelStage } from "@/components/ModelStage";
import type { ScaleReport } from "@/lib/optimize";
import {
  ActionButton,
  AutoRefresh,
  DeleteButton,
  ShareBox,
  VisibilityButton,
} from "./ProductActions";

const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

const STAGES = [
  "Photos",
  "3D model",
  "Your check",
  "Publish",
  "Live",
] as const;

/** How far the listing has got: stages before the index are done, the index is current. */
function stageOf(p: {
  status: string;
  vendor_approved: number;
  current_job_id: string | null;
}) {
  if (p.status === "live" || p.status === "hidden") return 5;
  if (p.status === "needs_review") return p.vendor_approved ? 3 : 2;
  if (p.status === "processing") return 1;
  if (p.status === "rejected") return 3;
  return p.current_job_id ? 0 : 1;
}

function Progress({ stage, rejected }: { stage: number; rejected: boolean }) {
  return (
    <ol className="mt-5 grid grid-cols-5 gap-1.5" aria-label="Listing progress">
      {STAGES.map((label, i) => {
        const done = i < stage;
        const now = i === stage;
        return (
          <li key={label} aria-current={now ? "step" : undefined}>
            <span
              className={`block h-[3px] rounded-full ${done ? "bg-brass-fill" : now ? (rejected ? "bg-bad" : "bg-brass-fill/45") : "bg-line"}`}
            />
            <span
              className={`mt-1.5 block text-[12px] leading-tight ${done ? "text-ink-2" : now ? "font-semibold text-ink" : "text-ink-3"}`}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default async function ProductPage({
  params,
  searchParams,
}: PageProps<"/dashboard/products/[id]">) {
  const vendor = (await currentVendor())!;
  const { id } = await params;
  const saved = (await searchParams).saved;
  const detail = await productDetail(id);
  if (!detail || (detail.product.vendor_id !== vendor.id && !vendor.is_admin))
    notFound();
  const { product, photos, job } = detail;

  const modelUrl = storage.publicUrl(job?.optimised_glb_path);
  const posterUrl = storage.publicUrl(job?.poster_path);
  const report = job?.scale_report
    ? (JSON.parse(job.scale_report) as ScaleReport)
    : null;
  const freeRegenLeft = Math.max(
    0,
    freeRemakes(vendor) - product.regenerations_used,
  );
  const shareUrl = vendor.slug
    ? `${await baseUrl()}${productUrl(vendor, product)}`
    : null;
  const [stats7, stats30] = await Promise.all([
    productStats(product.id, 7),
    productStats(product.id, 30),
  ]);
  const [w, h, d] = report?.finalSizeCm ?? [
    product.width_cm,
    product.height_cm,
    product.depth_cm,
  ];
  // A side far from what was entered means one of the measurements is likely wrong.
  // Thin sides are skipped: a few millimetres there look like a big difference.
  const sizeOff = report
    ? (["wide", "high", "deep"] as const)
        .map((side, i) => ({
          side,
          entered: report.targetCm[i],
          shown: report.finalSizeCm[i],
          off: Math.abs(report.finalSizeCm[i] / report.targetCm[i] - 1),
        }))
        .filter((s) => s.off > 0.15 && s.entered > Math.max(...report.targetCm) * 0.15)
        .sort((a, b) => b.off - a.off)[0]
    : undefined;
  const remakeHref = `/dashboard/products/${product.id}/photos`;
  const reshoot =
    product.status === "draft" && product.credit_state === "reserved";
  const { all: versionJobs, versions } = await listingVersions(product);
  const ACTIVE = ["queued", "submitted", "generating", "optimising"];
  const versionRunning = versions.some((v) => ACTIVE.includes(v.status));
  // Never offer more than the engines this listing hasn't used yet.
  const enginesLeft = config.versionVariants.filter(
    (k) => !versionJobs.some((v) => v.status !== "failed" && v.variant_key === k),
  ).length;
  const versionsLeft = Math.max(
    0,
    Math.min(
      enginesLeft,
      maxVersions(vendor) - versions.filter((v) => v.status !== "failed").length,
    ),
  );
  const checking =
    product.status === "needs_review" && !product.vendor_approved;
  const showVersions = checking && versionJobs.length > 1;

  return (
    <div>
      {(product.status === "processing" || (checking && versionRunning)) && (
        <AutoRefresh productId={product.id} />
      )}
      <div className="flex items-center justify-between gap-3">
        <Link href="/dashboard" className="btn-quiet -ml-3 min-h-10">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="m15 6-6 6 6 6" />
          </svg>
          All products
        </Link>
        {product.status !== "processing" && (
          <Link
            href={`/dashboard/products/${product.id}/edit`}
            className="btn-quiet -mr-3 min-h-10"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
            </svg>
            Edit details
          </Link>
        )}
      </div>
      {saved && (
        <p
          className="mt-2 rounded-[var(--r)] bg-ok-soft px-4 py-3 text-[14.5px] text-ok"
          role="status"
        >
          Changes saved.
        </p>
      )}

      <div className="mt-2 grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-36 lg:self-start">
          {product.status === "processing" && (
            <div className="stage-floor relative flex aspect-square flex-col items-center justify-center overflow-clip rounded-[var(--r-panel)] border border-line p-8 text-center">
              <span
                className="h-10 w-10 animate-spin rounded-full border-[3px] border-line-strong border-t-brass"
                aria-hidden="true"
              />
              <p className="cond mt-5 text-[30px]">
                {job?.status === "optimising"
                  ? "Setting it to real size"
                  : "Building your 3D model"}
              </p>
              {job?.status === "generating" && (
                <div
                  className="mt-4 h-[3px] w-56 overflow-hidden rounded-full bg-line"
                  role="progressbar"
                  aria-label="Progress"
                  aria-valuenow={job.progress ?? 0}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full bg-brass-fill transition-[width] duration-700"
                    style={{ width: `${Math.max(5, job.progress ?? 0)}%` }}
                  />
                </div>
              )}
              <p className="mt-4 max-w-[34ch] text-[14.5px] text-ink-2">
                This usually takes 5 to 10 minutes. You can leave this page; we
                keep working.
              </p>
            </div>
          )}
          {modelUrl && product.status !== "processing" && (
            <ModelStage
              src={modelUrl}
              poster={posterUrl}
              alt={product.name}
              size={{ w, h, d }}
              modelBytes={job?.file_size}
              eager
              capturePosterUrl={
                job && !job.poster_rendered && job.status === "done"
                  ? `/api/products/${product.id}/poster`
                  : undefined
              }
              className="overflow-clip rounded-[var(--r-panel)]"
            />
          )}
          {!modelUrl && product.status !== "processing" && (
            <div className="grid grid-cols-2 gap-2.5">
              {ANGLES.map((a) => {
                const p = photos.find((x) => x.angle === a.id);
                return (
                  <figure key={a.id}>
                    <div className="aspect-[3/4] overflow-clip rounded-[var(--r-panel)] border border-line bg-raised">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p && (
                        <img
                          src={storage.publicUrl(p.storage_path)!}
                          alt={a.label}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <figcaption className="mt-1 text-[13px] text-ink-3">
                      {a.label}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <StatusBadge status={product.status} />
          <h1 className="cond mt-3 text-[44px] sm:text-[54px]">
            {product.name}
          </h1>
          <p className="mt-2 text-[15px] text-ink-2">
            {categoryById(product.category).label}
            {product.variant ? `, ${product.variant}` : ""}
          </p>
          {product.price_ngn != null && (
            <p className="mt-2 text-[20px] font-semibold text-brass">
              {formatNaira(product.price_ngn)}
            </p>
          )}
          <Progress
            stage={stageOf(product)}
            rejected={product.status === "rejected"}
          />

          <dl className="mt-5 grid grid-cols-3 border-y border-line">
            {(
              [
                ["Width", w],
                ["Depth", d],
                ["Height", h],
              ] as const
            ).map(([label, v], i) => (
              <div
                key={label}
                className={`py-3 ${i ? "border-l border-line pl-4" : ""}`}
              >
                <dd className="figure text-[30px]">
                  {n(v)}
                  <span
                    className="ml-1 text-[14px] font-medium text-ink-3"
                    style={{ fontStretch: "100%" }}
                  >
                    cm
                  </span>
                </dd>
                <dt className="mt-1 text-[13px] text-ink-2">{label}</dt>
              </div>
            ))}
          </dl>

          {product.reject_reason && (
            <div className="mt-5 rounded-[var(--r)] bg-bad-soft px-4 py-3 text-[14.5px]">
              <p className="font-semibold text-bad">Note from SeeAm</p>
              <p className="mt-1 whitespace-pre-line text-ink">
                {product.reject_reason}
              </p>
            </div>
          )}

          {reshoot && (
            <section className="mt-6 grid gap-3">
              <h2 className="text-[19px] font-semibold">New photos needed</h2>
              <p className="text-[15px] text-ink-2">
                Take the photos again following the note above. Making the new
                model is free.
              </p>
              <Link href={remakeHref} className="btn-brass w-full">
                Upload new photos
              </Link>
              <Link href="/guide/photos" className="btn-out w-full">
                See how to take good photos
              </Link>
            </section>
          )}

          {product.status === "draft" && !reshoot && (
            <section className="mt-6 grid gap-3">
              <h2 className="text-[19px] font-semibold">Make the 3D model</h2>
              <p className="text-[15px] text-ink-2">
                {product.credit_state === "reserved"
                  ? "This retry is free."
                  : vendor.trial
                    ? vendor.credit_balance > 0
                      ? `Uses 1 free try. You have ${vendor.credit_balance}.`
                      : "You’ve used your free tries. Your photos and size are saved."
                    : `Uses 1 credit. You have ${vendor.credit_balance}.`}
              </p>
              {vendor.credit_balance > 0 ||
              product.credit_state === "reserved" ? (
                <ActionButton
                  url={`/api/products/${product.id}/generate`}
                  label="Make the 3D model"
                />
              ) : (
                <Link href="/dashboard/credits" className="btn-brass w-full">
                  Buy credits
                </Link>
              )}
              <Link href={remakeHref} className="btn-out w-full">
                Change photos or size
              </Link>
              {product.credit_state !== "reserved" && (
                <DeleteButton productId={product.id} />
              )}
            </section>
          )}

          {product.status === "needs_review" && (
            <section className="mt-6">
              <h2 className="text-[19px] font-semibold">Check your model</h2>
              <ol className="mt-3 border-t border-line">
                {[
                  "Turn it around. Does it look like your product from every side?",
                  "Tap “See it in your space” and check the size next to something you know.",
                ].map((t, i) => (
                  <li
                    key={t}
                    className="flex gap-4 border-b border-line py-3 text-[15px] text-ink-2"
                  >
                    <span className="figure w-4 shrink-0 text-[22px] text-brass">
                      {i + 1}
                    </span>
                    {t}
                  </li>
                ))}
              </ol>
              {report && (
                <p className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-[var(--r)] border border-line px-4 py-3 text-[14.5px]">
                  <span>
                    <span className="text-ink-3">In the room: </span>
                    <span className="font-semibold">
                      {n(w)} wide × {n(d)} deep × {n(h)} high, cm
                    </span>
                  </span>
                  <Link
                    href={`/dashboard/products/${product.id}/edit`}
                    className="text-[14px] font-semibold text-brass underline"
                  >
                    Change the size
                  </Link>
                  {report.sizedFrom && (
                    <span className="basis-full text-[14px] text-ink-2">
                      Sized from the {report.sizedFrom} you entered. The other
                      sides follow the product’s real shape.
                    </span>
                  )}
                  {sizeOff && (
                    <span className="basis-full text-[14px] text-warn">
                      You entered {n(sizeOff.entered)} cm {sizeOff.side}, but it
                      comes out at {n(sizeOff.shown)} cm. Check your
                      measurements, including any handles or lids.
                    </span>
                  )}
                </p>
              )}
              {product.vendor_approved ? (
                <div className="mt-4">
                  <ActionButton
                    url={`/api/products/${product.id}/approve`}
                    label="Publish now"
                  />
                </div>
              ) : (
                <div className="mt-4 grid gap-2.5">
                  <ActionButton
                    url={`/api/products/${product.id}/approve`}
                    label="Approve and publish"
                  />
                  {versionRunning ? (
                    <p
                      className="flex items-center gap-3 rounded-[var(--r)] border border-line px-4 py-3 text-[14.5px] text-ink-2"
                      role="status"
                    >
                      <span
                        className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-brass"
                        aria-hidden="true"
                      />
                      Making another version from the same photos. This can
                      take up to 20 minutes, and you can leave this page.
                    </p>
                  ) : versionsLeft > 0 ? (
                    <div>
                      <ActionButton
                        url={`/api/products/${product.id}/versions`}
                        label="Not quite right? Try another version"
                        variant="secondary"
                      />
                      <p className="mt-1.5 text-center text-[13.5px] text-ink-3">
                        Same photos, made a different way. Included in your credit.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-[var(--r)] border border-line p-4">
                      <p className="text-[14.5px] text-ink-2">
                        {vendor.trial
                          ? "Doesn’t look right? Clearer photos usually fix it."
                          : "You’ve tried every version of these photos. If none looks right, clearer photos usually fix it."}
                      </p>
                      <Link href={remakeHref} className="btn-out mt-3 w-full">
                        {freeRegenLeft > 0
                          ? "Retake the photos (free)"
                          : vendor.trial
                            ? "Retake the photos (1 free try)"
                            : "Retake the photos (1 credit)"}
                      </Link>
                      <Link
                        href="/guide/photos"
                        className="mt-2 block text-center text-[14px]"
                      >
                        How to take good photos
                      </Link>
                    </div>
                  )}
                  {versionsLeft > 0 && (
                    <Link
                      href={remakeHref}
                      className="btn-quiet w-full text-[14.5px]"
                    >
                      Change the photos or size instead
                    </Link>
                  )}
                </div>
              )}
            </section>
          )}

          {product.status === "live" && shareUrl && (
            <ShareBox
              url={shareUrl}
              arUrl={shareUrl.replace("/p/", "/ar/")}
              productName={product.name}
              pageHref={productUrl(vendor, product)}
              qrDataUrl={await QRCode.toDataURL(shareUrl, {
                margin: 1,
                width: 512,
                color: { dark: "#121317", light: "#f2f0ea" },
              })}
            />
          )}

          {product.status === "live" && (
            <section className="mt-8">
              <h2 className="text-[19px] font-semibold">Manage</h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <Link href={remakeHref} className="btn-out">
                  Make the model again
                </Link>
                <VisibilityButton productId={product.id} hidden={false} />
              </div>
            </section>
          )}

          {product.status === "hidden" && (
            <section className="mt-6 grid gap-3">
              <h2 className="text-[19px] font-semibold">Hidden from buyers</h2>
              <p className="text-[15px] text-ink-2">
                Your link shows that this product isn’t available, and it isn’t
                on your shop page. Everything else is kept.
              </p>
              <VisibilityButton productId={product.id} hidden />
            </section>
          )}

          {(product.status === "live" ||
            product.status === "hidden" ||
            stats30.view > 0) && (
            <section className="mt-8">
              <h2 className="text-[19px] font-semibold">Activity</h2>
              <table className="mt-3 w-full text-[15px]">
                <thead className="text-left text-[13px] text-ink-3">
                  <tr>
                    <th className="pb-2 font-medium">
                      <span className="sr-only">Event</span>
                    </th>
                    <th className="pb-2 text-right font-medium">7 days</th>
                    <th className="pb-2 text-right font-medium">30 days</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ["Page views", "view"],
                      ["Turned in 3D", "interact"],
                      ["Placed in a room", "ar_launch"],
                      ["WhatsApp chats", "whatsapp_tap"],
                    ] as const
                  ).map(([label, k]) => (
                    <tr key={k} className="border-t border-line">
                      <td className="py-2.5 text-ink-2">{label}</td>
                      <td className="figure py-2.5 text-right text-[22px]">
                        {stats7[k]}
                      </td>
                      <td className="figure py-2.5 text-right text-[22px]">
                        {stats30[k]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <div className="mt-8 grid gap-2.5">
            {modelUrl && <PhotoStrip photos={photos} />}

            {report && (
              <details className="panel px-5 py-4 text-[14.5px]">
                <summary className="cursor-pointer font-semibold">
                  Model details
                </summary>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
                  <dt className="text-ink-3">Size in the room</dt>
                  <dd>
                    {n(w)} × {n(d)} × {n(h)} cm
                  </dd>
                  <dt className="text-ink-3">File size</dt>
                  <dd>
                    {job?.file_size
                      ? (job.file_size / 1024 / 1024).toFixed(2) + " MB"
                      : "None"}
                  </dd>
                  <dt className="text-ink-3">Faces</dt>
                  <dd>{job?.face_count?.toLocaleString() ?? "None"}</dd>
                </dl>
                {report.mode === "uniform" && (
                  <p className="mt-3 rounded-[var(--r)] bg-warn-soft px-3 py-2 text-warn">
                    The model’s shape doesn’t quite match your measurements.
                    Check them again; our team also reviews this.
                  </p>
                )}
              </details>
            )}

            {vendor.is_admin ? (
              <Link
                href={`/admin/compare/${product.id}`}
                className="btn-out w-full"
              >
                Compare 3D models (admin)
              </Link>
            ) : null}
          </div>
        </div>
      </div>

      {showVersions && (
        <section
          className="mt-10 border-t border-line pt-8"
          aria-labelledby="versions-title"
        >
          <h2 id="versions-title" className="cond text-[34px]">
            Pick the best version
          </h2>
          <p className="mt-2 max-w-[60ch] text-[15px] text-ink-2">
            Each one is made from the same photos and set to your measurements.
            Turn them around, then use the one that looks most like your
            product.
          </p>
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {versionJobs.map((v, i) => (
              <VersionCard
                key={v.id}
                job={v}
                index={i}
                productId={product.id}
                name={product.name}
                current={v.id === product.current_job_id}
                fallback={{
                  w: product.width_cm,
                  h: product.height_cm,
                  d: product.depth_cm,
                }}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function VersionCard({
  job,
  index,
  productId,
  name,
  current,
  fallback,
}: {
  job: ModelJob;
  index: number;
  productId: string;
  name: string;
  current: boolean;
  fallback: { w: number; h: number; d: number };
}) {
  const url = storage.publicUrl(job.optimised_glb_path);
  const rep = job.scale_report
    ? (JSON.parse(job.scale_report) as ScaleReport)
    : null;
  const [w, h, d] = rep?.finalSizeCm ?? [fallback.w, fallback.h, fallback.d];
  const busy = ["queued", "submitted", "generating", "optimising"].includes(
    job.status,
  );
  return (
    <article
      className={`panel flex flex-col overflow-clip ${current ? "border-brass/70" : ""}`}
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-4">
        <h3 className="font-semibold">Version {index + 1}</h3>
        {current && (
          <span className="tag bg-brass-soft text-brass">Showing now</span>
        )}
      </div>
      <div className="mt-3 aspect-square">
        {job.status === "done" && url ? (
          <ModelStage
            src={url}
            poster={storage.publicUrl(job.poster_path)}
            alt={`${name}, version ${index + 1}`}
            size={{ w, h, d }}
            modelBytes={job.file_size}
            showAR={false}
            className="h-full"
          />
        ) : busy ? (
          <div className="stage-floor flex h-full flex-col items-center justify-center p-6 text-center">
            <span
              className="h-8 w-8 animate-spin rounded-full border-[3px] border-line-strong border-t-brass"
              aria-hidden="true"
            />
            <p className="mt-4 font-semibold">
              {job.status === "optimising"
                ? "Setting it to real size"
                : "Making this version"}
            </p>
            <div
              className="mt-3 h-[3px] w-40 overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-label="Progress"
              aria-valuenow={job.progress ?? 0}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-brass-fill transition-[width] duration-700"
                style={{ width: `${Math.max(5, job.progress ?? 0)}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center bg-raised p-6 text-center text-[14.5px] text-ink-2">
            This version didn’t work. It doesn’t count as a try.
          </div>
        )}
      </div>
      <div className="p-4">
        {current ? (
          <p className="text-center text-[14px] text-ink-3">
            This is the one buyers will see.
          </p>
        ) : job.status === "done" ? (
          <ActionButton
            url={`/api/products/${productId}/versions`}
            body={{ use: job.id }}
            label="Use this one"
            variant="secondary"
          />
        ) : null}
      </div>
    </article>
  );
}
