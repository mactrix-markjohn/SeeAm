import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { config } from "./config";
import { col, list, type ModelJob, type Vendor } from "./db";
import { falBalanceUsd } from "./fal";

/**
 * Free accounts: a vendor who signs in with Google gets config.freeTries credits.
 * Every model a free account makes uses one, remakes included, and free tries pause
 * before the fal.ai balance runs out, so the owner can always still make models.
 */

/** What one credit includes besides the model. The prices in payments.ts depend on these. */
export const freeRemakes = (v: Vendor) => (v.is_admin ? config.freeRegenerations : 0);
export const maxVersions = (v: Vendor) => (v.is_admin ? config.maxVersions : v.trial ? 0 : 1);

export const TRIAL_PAUSED =
  "Free tries are paused right now. Your photos are saved and you haven’t used a try. Watch the WhatsApp group for when they open again.";

const counter = () => col.counters().doc("free_tries");

/** Checks that run before a free account starts a model. Throws a message the vendor can read. */
export async function assertTrialOpen(vendor: Vendor): Promise<void> {
  if (!vendor.trial) return;
  // Failed models give the try back, so attempts are capped too.
  const jobs = await list<ModelJob>(col.jobs().where("vendor_id", "==", vendor.id));
  if (jobs.length >= config.freeTries * 3)
    throw new Error("We couldn’t get a good model from these photos. Tell us in the WhatsApp group and we’ll help.");
  const balance = await falBalanceUsd();
  if (balance !== null && balance < config.trialReserveUsd) {
    console.warn(`[trial] paused: fal balance $${balance.toFixed(2)} is under the $${config.trialReserveUsd} reserve`);
    throw new Error(TRIAL_PAUSED);
  }
}

/** Reads the running total inside the caller's transaction; call before any write. */
export async function readTrialCount(t: Transaction): Promise<number> {
  const used = ((await t.get(counter())).data() as { used?: number } | undefined)?.used ?? 0;
  if (used >= config.freeTriesTotal) throw new Error(TRIAL_PAUSED);
  return used;
}

export const countTrial = (t: Transaction) => t.set(counter(), { used: FieldValue.increment(1) }, { merge: true });

export async function trialSummary() {
  const [snap, balance] = await Promise.all([counter().get(), falBalanceUsd()]);
  return {
    used: (snap.data() as { used?: number } | undefined)?.used ?? 0,
    total: config.freeTriesTotal,
    balance,
    paused: balance !== null && balance < config.trialReserveUsd,
  };
}

/** Background removal costs a little per photo, so free accounts get a fair number of uploads. */
export async function allowTrialCutout(vendor: Vendor): Promise<boolean> {
  if (!vendor.trial) return true;
  if ((vendor.photo_uploads ?? 0) >= config.trialPhotoLimit) return false;
  await col.vendors().doc(vendor.id).update({ photo_uploads: FieldValue.increment(1) });
  return true;
}
