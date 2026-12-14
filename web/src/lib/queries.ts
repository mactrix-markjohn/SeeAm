import { FieldValue } from "firebase-admin/firestore";
import { col, first, getById, list, type ModelJob, type Photo, type Product, type Vendor } from "./db";
import { productPhotos } from "./pipeline";

export const EVENT_TYPES = ["view", "interact", "ar_launch", "ar_tap", "whatsapp_tap"] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export type ProductStats = { view: number; interact: number; ar_launch: number; whatsapp_tap: number };

const day = (d: Date) => d.toISOString().slice(0, 10);

/** AN-1: one counter document per product per day (cheap reads, no personal data). */
export async function recordEvent(productId: string, type: EventType, device: string) {
  const today = day(new Date());
  await col
    .stats()
    .doc(`${productId}_${today}`)
    .set({ product_id: productId, day: today, [type]: FieldValue.increment(1), [`device_${device}`]: FieldValue.increment(1) }, { merge: true });
}

export async function productStats(productId: string, days?: number): Promise<ProductStats> {
  const rows = await list<Record<string, number | string>>(col.stats().where("product_id", "==", productId));
  const since = days ? day(new Date(Date.now() - (days - 1) * 86400_000)) : "";
  const stats: ProductStats = { view: 0, interact: 0, ar_launch: 0, whatsapp_tap: 0 };
  for (const r of rows) {
    if (since && String(r.day) < since) continue;
    for (const k of Object.keys(stats) as (keyof ProductStats)[]) stats[k] += Number(r[k] ?? 0);
  }
  return stats;
}

export async function vendorProducts(vendorId: string) {
  const products = await list<Product>(col.products().where("vendor_id", "==", vendorId));
  products.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return Promise.all(
    products.map(async (p) => {
      const job = await getById<ModelJob>(col.jobs(), p.current_job_id);
      const stats = p.status === "live" ? await productStats(p.id) : null;
      // The vendor's own front photo stands in until a 3D model (and its poster) exists.
      const front = job?.poster_path ? null : await getById<Photo>(col.photos(), `${p.id}_front`);
      return {
        ...p,
        poster_path: job?.poster_path ?? null,
        photo_path: front?.cutout_path ?? front?.storage_path ?? null,
        job_status: job?.status ?? null,
        job_progress: job?.progress ?? null,
        views: stats?.view ?? 0,
        rooms: stats?.ar_launch ?? 0,
        chats: stats?.whatsapp_tap ?? 0,
      };
    }),
  );
}

export async function productDetail(productId: string) {
  const product = await getById<Product>(col.products(), productId);
  if (!product) return null;
  const [photos, job, vendor] = await Promise.all([
    productPhotos(productId),
    getById<ModelJob>(col.jobs(), product.current_job_id),
    getById<Vendor>(col.vendors(), product.vendor_id),
  ]);
  return { product, photos, job, vendor: vendor! };
}

export async function vendorBySlug(slug: string) {
  return first<Vendor>(col.vendors().where("slug", "==", slug));
}

export async function liveProductBySlugs(vendorSlug: string, productSlug: string) {
  const vendor = await vendorBySlug(vendorSlug);
  if (!vendor) return null;
  const product = await first<Product>(
    col.products().where("vendor_id", "==", vendor.id).where("slug", "==", productSlug),
  );
  if (!product || product.status !== "live") return null;
  return productDetail(product.id);
}

/** A shop's product by its link, whatever its status (for the "not available" page). */
export async function productBySlugs(vendorSlug: string, productSlug: string) {
  const vendor = await vendorBySlug(vendorSlug);
  if (!vendor) return null;
  const product = await first<Product>(col.products().where("vendor_id", "==", vendor.id).where("slug", "==", productSlug));
  return product ? { vendor, product } : null;
}

/** A shop's live products with their posters, newest first. */
export async function liveShopProducts(vendorId: string) {
  const live = (await list<Product>(col.products().where("vendor_id", "==", vendorId)))
    .filter((p) => p.status === "live")
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return Promise.all(live.map(async (p) => ({ ...p, poster_path: (await getById<ModelJob>(col.jobs(), p.current_job_id))?.poster_path ?? null })));
}

export function productUrl(vendor: Pick<Vendor, "slug">, product: Pick<Product, "slug">) {
  return `/p/${vendor.slug}/${product.slug}`;
}

export { STATUS_LABEL } from "./status";
