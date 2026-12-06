import { handle, ownProduct, requireVendor } from "@/lib/api";
import { startGeneration } from "@/lib/pipeline";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/products/[id]/generate">) => {
  const vendor = await requireVendor();
  const { id } = await ctx.params;
  const product = await ownProduct(vendor, id);
  const body = (await req.json().catch(() => ({}))) as { regenerate?: boolean };
  await startGeneration(product.id, vendor, { regenerate: !!body.regenerate });
  return Response.json({ ok: true });
});
