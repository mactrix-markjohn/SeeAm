import { getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type DocumentData, type Firestore, type Query } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";
import { config } from "./config";

/**
 * Firestore (named database "seeam") via the Admin SDK. Client access is
 * closed by security rules; only this server reads and writes.
 * On App Hosting credentials come from the runtime service account; locally
 * set FIRESTORE_EMULATOR_HOST / FIREBASE_STORAGE_EMULATOR_HOST.
 */

export function firebaseApp(): App {
  return (
    getApps()[0] ??
    initializeApp({ projectId: config.firebaseProjectId, storageBucket: config.storageBucket })
  );
}

declare global {
  var __seeamFirestore: Firestore | undefined;
}

export function fdb(): Firestore {
  if (!globalThis.__seeamFirestore) {
    const store = getFirestore(firebaseApp(), config.firestoreDatabase);
    store.settings({ ignoreUndefinedProperties: true });
    globalThis.__seeamFirestore = store;
  }
  return globalThis.__seeamFirestore;
}

export const col = {
  vendors: () => fdb().collection("vendors"),
  sessions: () => fdb().collection("sessions"),
  products: () => fdb().collection("products"),
  photos: () => fdb().collection("photos"),
  jobs: () => fdb().collection("model_jobs"),
  payments: () => fdb().collection("payments"),
  ledger: () => fdb().collection("credit_ledger"),
  /** Daily counters per product: `${productId}_${YYYY-MM-DD}` */
  stats: () => fdb().collection("product_stats"),
  counters: () => fdb().collection("counters"),
};

export const newId = () => randomUUID();
export const nowIso = () => new Date().toISOString();

export async function getById<T>(c: FirebaseFirestore.CollectionReference, id: string | null | undefined): Promise<T | null> {
  if (!id) return null;
  const snap = await c.doc(id).get();
  return snap.exists ? ({ ...snap.data(), id: snap.id } as T) : null;
}

export async function list<T>(q: Query<DocumentData>): Promise<T[]> {
  const snap = await q.get();
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
}

export async function first<T>(q: Query<DocumentData>): Promise<T | null> {
  const [row] = await list<T>(q.limit(1));
  return row ?? null;
}

/** Strip the id before writing (it is the document key). */
export function withoutId<T extends { id?: string }>(row: T): Omit<T, "id"> {
  const { id: _id, ...rest } = row;
  void _id;
  return rest;
}

export type Vendor = {
  id: string;
  phone: string;
  email: string | null;
  business_name: string | null;
  slug: string | null;
  logo_path: string | null;
  whatsapp: string | null;
  city: string | null;
  instagram: string | null;
  website: string | null;
  credit_balance: number;
  is_admin: number;
  /** 1 for a free account that hasn't paid yet: limited tries, no free remakes. */
  trial?: 0 | 1;
  photo_uploads?: number;
  created_at: string;
};

/** "hidden": was live, taken offline by the vendor; the link shows an unavailable page until shown again. */
export type ProductStatus = "draft" | "processing" | "needs_review" | "live" | "hidden" | "rejected";

export type Product = {
  id: string;
  vendor_id: string;
  name: string;
  slug: string;
  category: string;
  price_ngn: number | null;
  description: string | null;
  variant: string | null;
  height_cm: number;
  width_cm: number;
  depth_cm: number;
  status: ProductStatus;
  vendor_approved: number;
  admin_approved: number;
  reject_reason: string | null;
  current_job_id: string | null;
  regenerations_used: number;
  credit_state: "none" | "reserved" | "used" | "refunded";
  /** Extra rotation set by admin, in 90° steps */
  turn_deg: number;
  created_at: string;
  updated_at: string;
};

export type Photo = {
  id: string;
  product_id: string;
  angle: "front" | "back" | "left" | "right";
  storage_path: string;
  width: number | null;
  height: number | null;
  quality_score: number | null;
  quality_notes: string | null;
  /** Same photo with the background removed, on plain white (sent to the 3D model) */
  cutout_path?: string | null;
  /** Share of the photo kept as product (0–1) */
  cutout_coverage?: number | null;
  created_at: string;
};

export type JobStatus = "queued" | "submitted" | "generating" | "optimising" | "done" | "failed";

export type ModelJob = {
  id: string;
  product_id: string;
  /** "experiment" jobs come from admin model comparisons and never change the listing by themselves */
  kind?: "listing" | "experiment" | "version";
  /** For "version" jobs: the listing job whose photos it was made from */
  base_job_id?: string | null;
  variant_key?: string | null;
  variant_label?: string | null;
  /** JSON of the Tripo parameters used */
  settings?: string | null;
  vendor_id: string;
  status: JobStatus;
  provider: string;
  provider_task_id: string | null;
  provider_model: string | null;
  progress: number | null;
  attempts: number;
  raw_glb_path: string | null;
  preview_path: string | null;
  optimised_glb_path: string | null;
  usdz_path: string | null;
  poster_path: string | null;
  /** 1 once a front-facing poster has been captured from the final model */
  poster_rendered: number;
  file_size: number | null;
  face_count: number | null;
  credit_cost: number | null;
  /** Estimated cost in US dollars (fal jobs, and Tripo credits × $0.01) */
  cost_usd?: number | null;
  scale_report: string | null;
  flags: string | null;
  error: string | null;
  /** Epoch ms: don't ask Tripo again before this */
  next_poll_at: number | null;
  /** Epoch ms: an optimisation run holds the job until this time */
  lease_until: number | null;
  created_at: string;
  updated_at: string;
};
