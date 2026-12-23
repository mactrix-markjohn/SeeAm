import { handle, ownProduct, requireVendor } from "@/lib/api";
import { startGeneration } from "@/lib/pipeline";

export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/products/[id]/generate">) => {
  const vendor = await requireVendor();
  const { id } = await ctx.params;
  const product = await ownProduct(vendor, id);
  await startGeneration(product.id, vendor);
  return Response.json({ ok: true });
});
