import sharp from "sharp";
import { handle, HttpError, ownProduct, requireVendor } from "@/lib/api";
import { ANGLES } from "@/lib/categories";
import { col, nowIso, type Photo } from "@/lib/db";
import { addCutout, backgroundRemovalEnabled } from "@/lib/cutout";
import { checkPhoto } from "@/lib/optimize";
import { storage } from "@/lib/storage";
import { allowTrialCutout } from "@/lib/trial";

const MAX_BYTES = 15 * 1024 * 1024;

/** Upload or replace the photo for one angle. Each photo is its own request, so a dropped connection only repeats one photo. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/products/[id]/photos">) => {
  const vendor = await requireVendor();
  const { id } = await ctx.params;
  const product = await ownProduct(vendor, id);
  if (product.status === "processing") throw new HttpError(409, "Wait for the current generation to finish");

  const form = await req.formData();
  const angle = String(form.get("angle"));
  const file = form.get("file");
  if (!ANGLES.some((a) => a.id === angle)) throw new HttpError(400, "Unknown angle");
  if (!(file instanceof File) || file.size === 0) throw new HttpError(400, "No photo");
  if (file.size > MAX_BYTES) throw new HttpError(413, "Photo is too large");

  // Normalise: apply EXIF rotation, strip metadata (location etc.), cap size.
  const input = Buffer.from(await file.arrayBuffer());
  const jpeg = await sharp(input)
    .rotate()
    .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
  const check = await checkPhoto(jpeg);

  const key = await storage.put(`photos/${vendor.id}/${product.id}/${angle}-${Date.now()}.jpg`, jpeg);
  // One document per product + angle, so a new photo replaces the old one.
  const photo: Omit<Photo, "id"> = {
    product_id: product.id,
    angle: angle as Photo["angle"],
    storage_path: key,
    width: check.width,
    height: check.height,
    quality_score: check.score,
    quality_notes: check.warnings.join("\n") || null,
    cutout_path: null,
    cutout_coverage: null,
    created_at: nowIso(),
  };
  const photoId = `${product.id}_${angle}`;
  await col.photos().doc(photoId).set(photo);

  // PU-4: remove the background so rugs, floors and furniture don't end up in the model.
  const warnings = [...check.warnings];
  if (backgroundRemovalEnabled() && (await allowTrialCutout(vendor))) {
    const r = await addCutout({ ...photo, id: photoId }, vendor.id, jpeg);
    if (r.warning) warnings.push(r.warning);
  }
  return Response.json({ ok: true, warnings });
});

export const DELETE = handle(async (req: Request, ctx: RouteContext<"/api/products/[id]/photos">) => {
  const vendor = await requireVendor();
  const { id } = await ctx.params;
  const product = await ownProduct(vendor, id);
  const angle = new URL(req.url).searchParams.get("angle");
  await col.photos().doc(`${product.id}_${angle}`).delete();
  return Response.json({ ok: true });
});
