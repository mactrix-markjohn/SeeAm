import { col, getById, type Product } from "@/lib/db";
import { EVENT_TYPES, recordEvent, type EventType } from "@/lib/queries";
import { deviceType } from "@/lib/util";

/** AN-1: anonymous shopper events. No personal data is stored. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { productId?: string; type?: string };
  if (!body.productId || !body.type || !EVENT_TYPES.includes(body.type as EventType)) {
    return new Response(null, { status: 204 });
  }
  const product = await getById<Product>(col.products(), body.productId);
  if (product?.status === "live") {
    await recordEvent(product.id, body.type as EventType, deviceType(req.headers.get("user-agent")));
  }
  return new Response(null, { status: 204 });
}
