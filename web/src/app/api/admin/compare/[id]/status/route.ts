import { handle, HttpError, requireVendor } from "@/lib/api";
import { advanceJob, experimentJobs } from "@/lib/pipeline";

/** Polled by the compare page: moves each running comparison job forward. */
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/admin/compare/[id]/status">) => {
  const vendor = await requireVendor();
  if (!vendor.is_admin) throw new HttpError(403, "Admins only");
  const { id } = await ctx.params;
  const active = (await experimentJobs(id)).filter((j) => ["queued", "generating", "optimising"].includes(j.status));
  for (const j of active) await advanceJob(j.id);
  return Response.json({ active: active.length });
});
