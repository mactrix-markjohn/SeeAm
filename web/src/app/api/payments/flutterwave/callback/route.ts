import { redirect } from "next/navigation";
import { verifyFlutterwave, type PaymentResult } from "@/lib/payments";

/** Customer returns here after paying. Verify, then go back to the credits page. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const txId = q.get("transaction_id");
  if (!txId || q.get("status") === "cancelled") redirect("/dashboard/credits?payment=cancelled");
  // If Flutterwave can't be reached, the minute check picks the payment up.
  const result: PaymentResult = await verifyFlutterwave(txId).catch(() => "pending" as const);
  redirect(`/dashboard/credits?payment=${result}`);
}
