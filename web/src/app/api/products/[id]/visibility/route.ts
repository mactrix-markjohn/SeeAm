import { z } from "zod";
import { handle, HttpError, ownProduct, requireVendor } from "@/lib/api";
import { setProduct } from "@/lib/pipeline";

const Input = z.object({ hidden: z.boolean() });

/** Take a live listing offline, or put a hidden one back. The link and the model stay the same. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/products/[id]/visibility">) => {
  const vendor = await requireVendor();
  const { id } = await ctx.params;
  const product = await ownProduct(vendor, id);
  const { hidden } = Input.parse(await req.json());
  if (hidden && product.status !== "live") throw new HttpError(409, "Only a live listing can be hidden");
  if (!hidden && product.status !== "hidden") throw new HttpError(409, "This listing isn’t hidden");
  await setProduct(product.id, { status: hidden ? "hidden" : "live" });
  return Response.json({ ok: true });
});
