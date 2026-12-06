import { handle, HttpError, ownProduct, requireVendor } from "@/lib/api";
import { col } from "@/lib/db";
import { productPhotos } from "@/lib/pipeline";

/** Delete a draft listing (never one that is processing, in review or live). */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/products/[id]">) => {
  const vendor = await requireVendor();
  const { id } = await ctx.params;
  const product = await ownProduct(vendor, id);
  if (product.status !== "draft" && product.status !== "rejected") {
    throw new HttpError(409, "Only drafts and rejected listings can be deleted");
  }
  if (product.credit_state === "reserved") throw new HttpError(409, "This listing holds a credit; generate it or ask support for a refund");
  const photos = await productPhotos(product.id);
  await Promise.all([...photos.map((p) => col.photos().doc(p.id).delete()), col.products().doc(product.id).delete()]);
  return Response.json({ ok: true });
});
