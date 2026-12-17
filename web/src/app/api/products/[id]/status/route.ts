import { handle, ownProduct, requireVendor } from "@/lib/api";
import { advanceJob, listingVersions } from "@/lib/pipeline";

/** Polled by the product page while a model is being made; each call moves the job forward. */
export const POST = handle(
  async (_req: Request, ctx: RouteContext<"/api/products/[id]/status">) => {
    const vendor = await requireVendor();
    const { id } = await ctx.params;
    const product = await ownProduct(vendor, id);
    const job = await advanceJob(product.current_job_id);
    // Versions the vendor asked for move forward on the same poll.
    for (const v of (await listingVersions(product)).versions) {
      if (
        ["queued", "submitted", "generating", "optimising"].includes(v.status)
      )
        await advanceJob(v.id);
    }
    const fresh = await ownProduct(vendor, id);
    return Response.json({
      status: fresh.status,
      job: job
        ? { status: job.status, progress: job.progress, error: job.error }
        : null,
    });
  },
);
