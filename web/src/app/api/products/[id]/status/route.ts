import { handle, ownProduct, requireVendor } from "@/lib/api";
import { advanceJob } from "@/lib/pipeline";

/** Polled by the product page while a model is being made; each call moves the job forward. */
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/products/[id]/status">) => {
  const vendor = await requireVendor();
  const { id } = await ctx.params;
  const product = await ownProduct(vendor, id);
  const job = await advanceJob(product.current_job_id);
  const fresh = await ownProduct(vendor, id);
  return Response.json({ status: fresh.status, job: job ? { status: job.status, progress: job.progress, error: job.error } : null });
});
