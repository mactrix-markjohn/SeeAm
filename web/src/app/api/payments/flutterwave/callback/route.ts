import { redirect } from "next/navigation";
import { verifyFlutterwave } from "@/lib/payments";

/** Customer returns here after paying. Verify, then go back to the credits page. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const txId = url.searchParams.get("transaction_id");
  const ref = url.searchParams.get("tx_ref") ?? "";
  let ok = false;
  if (txId && url.searchParams.get("status") !== "cancelled") {
    ok = await verifyFlutterwave(txId).catch(() => false);
  }
  redirect(ok ? `/dashboard/credits?paid=${encodeURIComponent(ref)}` : "/dashboard/credits?failed=1");
}
