import { handle, HttpError, ownProduct, requireVendor } from "@/lib/api";
import { maybeGoLive, setProduct } from "@/lib/pipeline";

/** RV-1: vendor approves the generated model. */
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/products/[id]/approve">) => {
  const vendor = await requireVendor();
  const { id } = await ctx.params;
  const product = await ownProduct(vendor, id);
  if (product.status !== "needs_review") throw new HttpError(409, "Nothing to approve yet");
  await setProduct(product.id, { vendor_approved: 1 });
  await maybeGoLive(product.id);
  return Response.json({ ok: true });
});
