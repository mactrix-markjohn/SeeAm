import { sizeSide } from "./categories";
import { config } from "./config";
import { addCredits, generationsToday } from "./credits";
import { creditsBought } from "./payments";
import { assertTrialOpen, countTrial, freeRemakes, maxVersions, readTrialCount } from "./trial";
import {
  col,
  fdb,
  getById,
  list,
  newId,
  nowIso,
  type ModelJob,
  type Photo,
  type Product,
  type Vendor,
} from "./db";
import { makePosters, optimiseModel } from "./optimize";
import { storage } from "./storage";
import { getProvider } from "./providers";
import { isFalConfigured } from "./fal";
import { listingVariant } from "./variants";
import { generationProvider, ProviderError } from "./tripo";

/**
 * Generation pipeline with no long-running worker:
 * - "Generate" uploads photos to Tripo and creates the task in the request.
 * - Each status check (vendor page polling, admin page, /api/cron/tick)
 *   advances the job: asks Tripo for progress, and when the model is ready
 *   downloads, optimises and publishes it. A lease stops two requests from
 *   optimising the same job.
 */

const POLL_INTERVAL_MS = 5_000;
const LEASE_MS = 5 * 60_000;

async function touchJob(id: string, fields: Partial<ModelJob>) {
  await col
    .jobs()
    .doc(id)
    .update({ ...fields, updated_at: nowIso() });
}

export async function setProduct(id: string, fields: Partial<Product>) {
  await col
    .products()
    .doc(id)
    .update({ ...fields, updated_at: nowIso() });
}

export async function productPhotos(productId: string) {
  return list<Photo>(col.photos().where("product_id", "==", productId));
}

/**
 * Start (or restart) generation for a product. Handles credits:
 * - first generation reserves one credit (PB-2)
 * - a reshoot requested by admin, or a platform failure, is free
 * - remakes are free up to config.freeRegenerations, then cost a credit (RV-3)
 * - free accounts pay a try for every model, and stop when free tries are paused (see trial.ts)
 */
export async function startGeneration(
  productId: string,
  vendor: Vendor,
) {
  const photos = await productPhotos(productId);
  if (!photos.some((p) => p.angle === "front"))
    throw new Error("A front photo is required");
  if (photos.length < 2) throw new Error("Add at least 2 photos");
  if ((await generationsToday(vendor.id)) >= config.dailyGenerationCap) {
    throw new Error("Daily generation limit reached. Try again tomorrow.");
  }
  await assertTrialOpen(vendor);

  const variant = listingVariant(
    config.defaultVariant,
    config.fallbackVariant,
    isFalConfigured(),
  );
  const jobId = newId();
  await fdb().runTransaction(async (t) => {
    const pRef = col.products().doc(productId);
    const vRef = col.vendors().doc(vendor.id);
    const [pSnap, vSnap] = await Promise.all([t.get(pRef), t.get(vRef)]);
    const product = pSnap.data() as Product | undefined;
    const balance = (vSnap.data() as Vendor).credit_balance;
    if (vendor.trial) await readTrialCount(t);
    if (!product || product.vendor_id !== vendor.id)
      throw new Error("Product not found");
    if (product.status === "processing")
      throw new Error("This product is already being generated");

    const updates: Partial<Product> = {};
    let charge = 0;
    let reason = "";
    if (
      product.credit_state === "none" ||
      product.credit_state === "refunded"
    ) {
      charge = 1;
      reason = "listing";
      updates.credit_state = "reserved";
    } else if (product.status !== "draft") {
      // Decided from the listing, never from what the browser asks for.
      if (product.regenerations_used >= freeRemakes(vendor)) {
        charge = 1;
        reason = "regeneration";
        // So a failed remake gives it back too.
        updates.credit_state = "reserved";
      }
      updates.regenerations_used = product.regenerations_used + 1;
    }
    if (charge && balance < charge)
      throw new Error(
        vendor.trial
          ? "You’ve used your free tries. Buy credits to make more."
          : "Not enough credits. Buy credits to generate.",
      );
    if (charge) await addCredits(vendor.id, -charge, reason, productId, t);

    const job: Omit<ModelJob, "id"> = {
      product_id: productId,
      vendor_id: vendor.id,
      status: "queued",
      provider: String(variant.params.provider ?? generationProvider.name),
      variant_key: variant.key,
      variant_label: variant.label,
      settings: JSON.stringify(variant.params),
      cost_usd: variant.estUsd,
      provider_task_id: null,
      provider_model: null,
      progress: 0,
      attempts: 0,
      raw_glb_path: null,
      preview_path: null,
      optimised_glb_path: null,
      usdz_path: null,
      poster_path: null,
      poster_rendered: 0,
      file_size: null,
      face_count: null,
      credit_cost: null,
      scale_report: null,
      flags: null,
      error: null,
      next_poll_at: null,
      lease_until: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    if (vendor.trial) countTrial(t);
    t.set(col.jobs().doc(jobId), job);
    t.update(pRef, {
      ...updates,
      status: "processing",
      current_job_id: jobId,
      vendor_approved: 0,
      admin_approved: 0,
      reject_reason: null,
      updated_at: nowIso(),
    });
  });

  await submit(jobId, photos, variant.params);
}

/** Called when a job fails for reasons outside the vendor's control (PB-4). */
async function failJob(job: ModelJob, error: string) {
  console.error("[pipeline] job failed", job.id, error);
  if (job.kind === "experiment" || job.kind === "version") {
    await touchJob(job.id, { status: "failed", error });
    return;
  }
  await fdb().runTransaction(async (t) => {
    const pRef = col.products().doc(job.product_id);
    const product = (await t.get(pRef)).data() as Product;
    t.update(col.jobs().doc(job.id), {
      status: "failed",
      error,
      updated_at: nowIso(),
    });
    const fields: Partial<Product> = {
      status: "draft",
      reject_reason:
        "We couldn’t make a 3D model from these photos, so it wasn’t counted. Check the photo tips and try again.",
      updated_at: nowIso(),
    };
    if (product.credit_state === "reserved") {
      await addCredits(
        product.vendor_id,
        1,
        "refund:generation_failed",
        product.id,
        t,
      );
      fields.credit_state = "refunded";
    }
    t.update(pRef, fields);
  });
}

async function submit(
  jobId: string,
  photos: Photo[],
  params: Record<string, string | number | boolean> = {},
) {
  const job = (await getById<ModelJob>(col.jobs(), jobId))!;
  try {
    const { provider: _p, use_cutouts, ...modelParams } = params;
    void _p;
    // Background-removed photos when we have them (unless a test asks for the originals).
    const useCutouts = use_cutouts !== false;
    const views = await Promise.all(
      photos.map(async (p) => ({
        angle: p.angle,
        data: await storage.get(
          useCutouts && p.cutout_path ? p.cutout_path : p.storage_path,
        ),
        fileName: `${p.angle}.jpg`,
      })),
    );
    const usedCutouts = useCutouts && photos.some((p) => p.cutout_path);
    const { taskId, model } = await getProvider(job.provider).submitMultiview(
      views,
      modelParams,
    );
    await touchJob(job.id, {
      settings: JSON.stringify({ ...params, used_cutouts: usedCutouts }),
      status: "generating",
      provider_task_id: taskId,
      provider_model: model,
      attempts: 1,
      next_poll_at: Date.now() + POLL_INTERVAL_MS,
    });
  } catch (err) {
    const e = err as ProviderError;
    if (e.kind === "balance") {
      // Our provider account is empty: not the vendor's fault, refund and alert.
      const who = job.provider === "fal" ? "fal.ai" : "Tripo";
      console.error(`[pipeline] ${who.toUpperCase()} BALANCE TOO LOW`);
      await failJob(job, `${who} balance too low. Top up ${who} credits.`);
    } else {
      await failJob(job, e.message);
    }
  }
}

/** Move one job forward if it's due. Safe to call often and from many requests. */
export async function advanceJob(
  jobId: string | null | undefined,
): Promise<ModelJob | null> {
  const job = await getById<ModelJob>(col.jobs(), jobId);
  if (!job) return null;
  const now = Date.now();

  if (
    job.status === "generating" &&
    job.provider_task_id &&
    (job.next_poll_at ?? 0) <= now
  ) {
    await touchJob(job.id, { next_poll_at: now + POLL_INTERVAL_MS });
    let info;
    try {
      info = await getProvider(job.provider).getTask(job.provider_task_id);
    } catch (err) {
      await touchJob(job.id, {
        error: (err as Error).message,
        next_poll_at: now + POLL_INTERVAL_MS * 3,
      });
      return job;
    }
    if (info.status === "pending") {
      await touchJob(job.id, { progress: info.progress, error: null });
      return { ...job, progress: info.progress };
    }
    if (info.status === "failed") {
      await failJob(job, info.error ?? "Generation failed");
      return getById<ModelJob>(col.jobs(), job.id);
    }
    if (await claimLease(job.id, "generating")) await finish(job.id);
  } else if (job.status === "optimising" && (job.lease_until ?? 0) < now) {
    // A previous run died mid-way: take over.
    if (await claimLease(job.id, "optimising")) await finish(job.id);
  }
  return getById<ModelJob>(col.jobs(), job.id);
}

async function claimLease(
  jobId: string,
  from: ModelJob["status"],
): Promise<boolean> {
  return fdb().runTransaction(async (t) => {
    const ref = col.jobs().doc(jobId);
    const job = (await t.get(ref)).data() as ModelJob;
    if (job.status !== from) return false;
    if (from === "optimising" && (job.lease_until ?? 0) >= Date.now())
      return false;
    t.update(ref, {
      status: "optimising",
      lease_until: Date.now() + LEASE_MS,
      updated_at: nowIso(),
    });
    return true;
  });
}

async function fetchBytes(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Which way an engine's models face. Unset means Tripo's (TRIPO_FRONT_AXIS). */
function frontAxisOf(settings: string | null | undefined): string | undefined {
  return settings?.includes("/rodin/") ? "+z" : undefined;
}

/** Store the raw model at once (Tripo links expire), then optimise and make posters. */
async function finish(jobId: string) {
  const job = (await getById<ModelJob>(col.jobs(), jobId))!;
  const product = (await getById<Product>(col.products(), job.product_id))!;
  const base = `models/${product.vendor_id}/${product.id}/${job.id}`;
  try {
    let rawKey = job.raw_glb_path;
    let previewKey = job.preview_path;
    if (!rawKey) {
      const info = await getProvider(job.provider).getTask(
        job.provider_task_id!,
      );
      if (!info.modelUrl) throw new Error("Task has no model URL");
      rawKey = await storage.put(
        `${base}/raw.glb`,
        await fetchBytes(info.modelUrl),
      );
      if (info.previewUrl) {
        const ext =
          new URL(info.previewUrl).pathname.split(".").pop()?.toLowerCase() ||
          "webp";
        previewKey = await storage
          .put(`${base}/preview.${ext}`, await fetchBytes(info.previewUrl))
          .catch(() => null);
      }
      await touchJob(job.id, {
        raw_glb_path: rawKey,
        preview_path: previewKey,
        credit_cost: info.credits ?? null,
        ...(info.credits != null ? { cost_usd: info.credits * 0.01 } : {}),
      });
    }

    const result = await optimiseModel(
      await storage.get(rawKey),
      {
        heightCm: product.height_cm,
        widthCm: product.width_cm,
        depthCm: product.depth_cm,
        sizeFrom: sizeSide(product.category, {
          width: product.width_cm,
          height: product.height_cm,
          depth: product.depth_cm,
        }),
        frontAxis: frontAxisOf(job.settings),
      },
      product.turn_deg ?? 0,
    );
    // Unique names per run: files are cached as immutable.
    const v = Date.now().toString(36);
    const glbKey = await storage.put(`${base}/model-${v}.glb`, result.glb);

    let posterKey: string | null = null;
    if (previewKey) {
      const { poster, og } = await makePosters(await storage.get(previewKey));
      posterKey = await storage.put(`${base}/poster-${v}.webp`, poster);
      await storage.put(`${base}/og-${v}.jpg`, og);
    } else {
      result.flags.push("no_poster");
    }

    await touchJob(job.id, {
      status: "done",
      progress: 100,
      optimised_glb_path: glbKey,
      poster_path: posterKey,
      poster_rendered: 0,
      file_size: result.bytes,
      face_count: result.faces,
      scale_report: JSON.stringify(result.report),
      flags: JSON.stringify(result.flags),
      error: null,
      lease_until: null,
    });
    if (!sideJob(job)) await setProduct(product.id, { status: "needs_review" });
  } catch (err) {
    console.error("[pipeline] finish failed", job.id, err);
    await touchJob(job.id, {
      status: "failed",
      error: (err as Error).message,
      lease_until: null,
    });
    // The raw model (if stored) is safe; an admin can re-run the optimiser.
    if (!sideJob(job)) await setProduct(product.id, { status: "needs_review" });
  }
}

/** Retry only the optimisation step (admin tool) using the stored raw GLB. */
export async function reoptimise(jobId: string) {
  const job = await getById<ModelJob>(col.jobs(), jobId);
  if (!job?.raw_glb_path) throw new Error("No raw model stored for this job");
  await touchJob(job.id, {
    status: "optimising",
    lease_until: Date.now() + LEASE_MS,
  });
  await finish(job.id);
}

/** Advance every active job (admin page and the scheduled /api/cron/tick). */
export async function advanceActiveJobs(limit = 5) {
  const jobs = await list<ModelJob>(
    col.jobs().where("status", "in", ["generating", "optimising"]).limit(limit),
  );
  for (const j of jobs) await advanceJob(j.id);
  return jobs.length;
}

/** Mark live when both vendor and admin have approved (RV-1, RV-2). */
export async function maybeGoLive(productId: string) {
  const p = await getById<Product>(col.products(), productId);
  if (
    p &&
    p.vendor_approved &&
    (p.admin_approved || !config.adminReview) &&
    p.status === "needs_review"
  ) {
    await setProduct(p.id, {
      status: "live",
      credit_state: p.credit_state === "reserved" ? "used" : p.credit_state,
    });
  }
}

/** Admin model comparison: send the product's photos to Tripo once per variant. */
export async function startExperiments(
  productId: string,
  variantKeys: string[],
) {
  const { variantByKey } = await import("./variants");
  const product = await getById<Product>(col.products(), productId);
  if (!product) throw new Error("Product not found");
  const photos = await productPhotos(productId);
  if (!photos.some((p) => p.angle === "front") || photos.length < 2)
    throw new Error("Product needs a front photo and one more");
  const started: string[] = [];
  for (const key of variantKeys) {
    const v = variantByKey(key);
    if (!v) continue;
    const jobId = newId();
    const job: Omit<ModelJob, "id"> = {
      product_id: productId,
      vendor_id: product.vendor_id,
      kind: "experiment",
      variant_key: v.key,
      variant_label: v.label,
      settings: JSON.stringify(v.params),
      status: "queued",
      provider: String(v.params.provider ?? "tripo"),
      cost_usd: v.estUsd ?? null,
      provider_task_id: null,
      provider_model: null,
      progress: 0,
      attempts: 0,
      raw_glb_path: null,
      preview_path: null,
      optimised_glb_path: null,
      usdz_path: null,
      poster_path: null,
      poster_rendered: 0,
      file_size: null,
      face_count: null,
      credit_cost: null,
      scale_report: null,
      flags: null,
      error: null,
      next_poll_at: null,
      lease_until: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    await col.jobs().doc(jobId).set(job);
    await submit(jobId, photos, v.params);
    started.push(jobId);
  }
  return started;
}

export async function experimentJobs(productId: string) {
  const jobs = await list<ModelJob>(
    col.jobs().where("product_id", "==", productId),
  );
  return jobs
    .filter((j) => sideJob(j))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** Make a compared result the listing's model; it goes back to review. */
export async function adoptJob(productId: string, jobId: string) {
  const job = await getById<ModelJob>(col.jobs(), jobId);
  if (!job || job.product_id !== productId || job.status !== "done")
    throw new Error("That result isn't ready");
  await setProduct(productId, {
    current_job_id: jobId,
    status: "needs_review",
    vendor_approved: 0,
    admin_approved: 0,
  });
}

/** Jobs that never change the listing by themselves: admin comparisons and vendor versions. */
function sideJob(job: ModelJob) {
  return job.kind === "experiment" || job.kind === "version";
}

/**
 * The vendor's versions of a listing: the model made from their photos, plus up to
 * maxVersions() made by other engines from the same photos, oldest first.
 */
export async function listingVersions(product: Product) {
  const jobs = await list<ModelJob>(
    col.jobs().where("product_id", "==", product.id),
  );
  const current = jobs.find((j) => j.id === product.current_job_id);
  if (!current)
    return { base: null, versions: [] as ModelJob[], all: [] as ModelJob[] };
  const baseId = current.kind === "version" ? current.base_job_id : current.id;
  const base = jobs.find((j) => j.id === baseId) ?? null;
  const versions = jobs
    .filter((j) => j.kind === "version" && j.base_job_id === baseId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { base, versions, all: base ? [base, ...versions] : versions };
}

/** "Try another version": run the next engine on the same photos. Included in the price, as many as maxVersions() allows. */
export async function tryAnotherVersion(productId: string, vendor: Vendor) {
  if (maxVersions(vendor) === 0)
    throw new Error("Other versions aren’t part of the free tries.");
  const { variantByKey } = await import("./variants");
  const product = await getById<Product>(col.products(), productId);
  if (!product || product.vendor_id !== vendor.id)
    throw new Error("Product not found");
  if (product.status !== "needs_review" || product.vendor_approved)
    throw new Error(
      "You can try another version while you’re checking the model.",
    );
  if (!isFalConfigured())
    throw new Error("Other versions aren’t available right now.");
  const { base, versions } = await listingVersions(product);
  if (!base)
    throw new Error("Make the first model before trying another version.");
  if (
    versions.some((v) =>
      ["queued", "submitted", "generating", "optimising"].includes(v.status),
    )
  )
    throw new Error("Another version is already being made.");
  const tried = versions.filter((v) => v.status !== "failed");
  // Failed ones can be tried again, but not for ever.
  if (tried.length >= maxVersions(vendor) || versions.length >= maxVersions(vendor) + 2)
    throw new Error(
      "You’ve tried every version for these photos. Retake the photos for a better model.",
    );
  if ((await generationsToday(vendor.id)) >= config.dailyGenerationCap)
    throw new Error("Daily limit reached. Try again tomorrow.");
  // Second versions come with bought credits, never with leftover free tries.
  if (!vendor.is_admin) {
    const [bought, mine] = await Promise.all([
      creditsBought(vendor.id),
      list<ModelJob>(col.jobs().where("vendor_id", "==", vendor.id)),
    ]);
    if (mine.filter((j) => j.kind === "version" && j.status !== "failed").length >= bought)
      throw new Error("You’ve used the second versions that came with your credits.");
  }

  const used = new Set([base.variant_key, ...tried.map((v) => v.variant_key)]);
  const key = config.versionVariants.find((k) => !used.has(k));
  const variant = key ? variantByKey(key) : undefined;
  if (!variant)
    throw new Error("No other version is available for these photos.");

  const photos = await productPhotos(productId);
  // One id per turn, so two quick taps can't start (and pay for) two.
  const jobId = `${base.id}_v${versions.length + 1}`;
  const job: Omit<ModelJob, "id"> = {
    product_id: productId,
    vendor_id: vendor.id,
    kind: "version",
    base_job_id: base.id,
    variant_key: variant.key,
    variant_label: variant.label,
    settings: JSON.stringify(variant.params),
    status: "queued",
    provider: String(variant.params.provider ?? "tripo"),
    cost_usd: variant.estUsd ?? null,
    provider_task_id: null,
    provider_model: null,
    progress: 0,
    attempts: 0,
    raw_glb_path: null,
    preview_path: null,
    optimised_glb_path: null,
    usdz_path: null,
    poster_path: null,
    poster_rendered: 0,
    file_size: null,
    face_count: null,
    credit_cost: null,
    scale_report: null,
    flags: null,
    error: null,
    next_poll_at: null,
    lease_until: null,
    created_at: nowIso(),
    updated_at: nowIso(),
  };
  await col.jobs().doc(jobId).create(job);
  await submit(jobId, photos, variant.params);
  return jobId;
}

/** The vendor picks one of their versions; it becomes the listing's model, still waiting for their approval. */
export async function useVersion(
  productId: string,
  vendor: Vendor,
  jobId: string,
) {
  const product = await getById<Product>(col.products(), productId);
  if (!product || product.vendor_id !== vendor.id)
    throw new Error("Product not found");
  if (product.status !== "needs_review")
    throw new Error("You can only switch versions while checking the model.");
  const { all } = await listingVersions(product);
  const pick = all.find((j) => j.id === jobId);
  if (!pick || pick.status !== "done")
    throw new Error("That version isn’t ready yet.");
  await setProduct(productId, {
    current_job_id: jobId,
    vendor_approved: 0,
    admin_approved: 0,
  });
}
