import { z } from "zod";
import { handle, HttpError, ownProduct, requireVendor } from "@/lib/api";
import { tryAnotherVersion, useVersion } from "@/lib/pipeline";

const Input = z.object({ use: z.string().min(1).optional() });

/** Without `use`: make another version from the same photos. With `use`: make that version the listing's model. */
export const POST = handle(
  async (req: Request, ctx: RouteContext<"/api/products/[id]/versions">) => {
    const vendor = await requireVendor();
    const { id } = await ctx.params;
    const product = await ownProduct(vendor, id);
    const { use } = Input.parse(await req.json().catch(() => ({})));
    try {
      if (use) await useVersion(product.id, vendor, use);
      else await tryAnotherVersion(product.id, vendor);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    return Response.json({ ok: true });
  },
);
