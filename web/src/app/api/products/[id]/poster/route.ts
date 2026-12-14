import { handle, HttpError, ownProduct, requireVendor } from "@/lib/api";
import { col, getById, nowIso, type ModelJob } from "@/lib/db";
import sharp from "sharp";
import { makePosters } from "@/lib/optimize";
import { storage } from "@/lib/storage";

/**
 * GN-6: the browser renders a front view of the final model with
 * <model-viewer> and sends it here. It replaces Tripo's preview, which shows
 * the raw model before it was turned and scaled.
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/products/[id]/poster">) => {
  const vendor = await requireVendor();
  const { id } = await ctx.params;
  const product = await ownProduct(vendor, id);
  const job = await getById<ModelJob>(col.jobs(), product.current_job_id);
  if (!job || job.status !== "done") throw new HttpError(409, "No finished model");
  if (job.poster_rendered) return Response.json({ ok: true, skipped: true });

  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length < 1000 || buf.length > 8 * 1024 * 1024) throw new HttpError(400, "Bad image");
  // A capture taken before the model was drawn is fully transparent: refuse it, so the
  // next view of the listing tries again instead of saving a blank picture.
  const alpha = (await sharp(buf).ensureAlpha().stats()).channels[3];
  if (!alpha || alpha.max < 16 || alpha.mean < 1) throw new HttpError(422, "Blank capture");
  const { poster, og } = await makePosters(buf);
  const base = `models/${product.vendor_id}/${product.id}/${job.id}`;
  const v = Date.now().toString(36);
  const posterKey = await storage.put(`${base}/poster-${v}.webp`, poster);
  await storage.put(`${base}/og-${v}.jpg`, og);
  await col.jobs().doc(job.id).update({ poster_path: posterKey, poster_rendered: 1, updated_at: nowIso() });
  return Response.json({ ok: true });
});
