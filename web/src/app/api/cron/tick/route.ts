import { timingSafeEqual } from "node:crypto";
import { config } from "@/lib/config";
import { advanceActiveJobs } from "@/lib/pipeline";
import { syncSignups } from "@/lib/signups";

/** Called by Cloud Scheduler every minute so jobs finish even if nobody is watching. */
export async function POST(req: Request) {
  const given = Buffer.from(req.headers.get("x-cron-secret") ?? "");
  const expected = Buffer.from(config.cronSecret);
  if (!config.cronSecret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const n = await advanceActiveJobs(10);
  await syncSignups(); // retries any signup that didn't reach the Google Sheet
  return Response.json({ advanced: n });
}
