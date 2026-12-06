import { timingSafeEqual } from "node:crypto";
import { config } from "@/lib/config";
import { verifyFlutterwave } from "@/lib/payments";

/** Flutterwave webhook: check the secret hash header, then verify the transaction by API. */
export async function POST(req: Request) {
  const given = Buffer.from(req.headers.get("verif-hash") ?? "");
  const expected = Buffer.from(config.flwWebhookHash);
  if (!config.flwWebhookHash || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const body = (await req.json()) as { event?: string; data?: { id?: number | string } };
  if (body.event === "charge.completed" && body.data?.id != null) {
    await verifyFlutterwave(String(body.data.id));
  }
  return Response.json({ ok: true });
}
