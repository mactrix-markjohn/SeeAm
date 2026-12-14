import sharp from "sharp";
import { col, type Vendor } from "./db";
import { vendorBySlug } from "./queries";
import { storage } from "./storage";
import { slugify } from "./util";

/** A shop's slug is set once from its first name and never changes, so shared links keep working. */
export async function ensureSlug(vendor: Vendor, name: string): Promise<string> {
  if (vendor.slug) return vendor.slug;
  const base = slugify(name) || "shop";
  let slug = base;
  for (let i = 2; (await vendorBySlug(slug)) !== null; i++) slug = `${base}-${i}`;
  return slug;
}

/** Resize an uploaded logo to a 256 px square WebP and store it. Returns null when no file was sent. */
export async function storeLogo(vendorId: string, file: FormDataEntryValue | null): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > 10 * 1024 * 1024) throw new Error("That logo is too large. Use one under 10 MB.");
  const buf = await sharp(Buffer.from(await file.arrayBuffer()))
    .rotate()
    .resize(256, 256, { fit: "cover" })
    .webp({ quality: 85 })
    .toBuffer();
  return storage.put(`logos/${vendorId}-${Date.now()}.webp`, buf);
}

export async function updateShop(vendorId: string, fields: Partial<Vendor>) {
  await col.vendors().doc(vendorId).update(fields);
}
