import { randomBytes } from "node:crypto";
import { config } from "./config";
import { addCredits } from "./credits";
import { col, fdb, list, nowIso, type Vendor } from "./db";

/**
 * Prices (23 Dec 2026). The most one credit can cost us is $1.20: the model ($0.65), one other
 * version ($0.53) and background removal. At ₦1,450 to the dollar that is ₦1,740, and Flutterwave
 * takes about 2.15%, so no bundle may go under ₦1,800 a credit.
 */
export const BUNDLES = [
  { credits: 1, priceNgn: config.pricePerCreditNgn },
  { credits: 5, priceNgn: 9_500 },
  { credits: 20, priceNgn: 37_000 },
];

type PaymentRow = { id: string; vendor_id: string; reference: string; amount_ngn: number; credits: number; status: string; created_at: string };

/** Without a real payment provider credits are free, so only local work and the owner may "buy" them. */
const liveKey = () => config.flwSecretKey.startsWith("FLWSECK-");
/** A test key would turn Flutterwave's test cards into free credits, so production needs the live one. */
export const canBuy = (v: Vendor) => (config.paymentsProvider === "flutterwave" && liveKey()) || process.env.NODE_ENV !== "production" || !!v.is_admin;

export async function startCheckout(vendor: Vendor, credits: number, origin = config.appUrl): Promise<string> {
  const bundle = BUNDLES.find((b) => b.credits === credits);
  if (!bundle) throw new Error("Unknown bundle");
  if (!canBuy(vendor)) throw new Error("Buying credits isn’t open yet.");
  const reference = `seeam_${Date.now()}_${randomBytes(4).toString("hex")}`;
  await col.payments().doc(reference).set({
    vendor_id: vendor.id,
    provider: config.paymentsProvider,
    reference,
    amount_ngn: bundle.priceNgn,
    credits: bundle.credits,
    status: "pending",
    created_at: nowIso(),
  });

  if (config.paymentsProvider !== "flutterwave") {
    // Local development: mark paid immediately.
    await markPaid(reference, bundle.priceNgn);
    return "/dashboard/credits?payment=paid";
  }

  const body = await flw<{ link: string }>("/payments", {
    tx_ref: reference,
    amount: bundle.priceNgn,
    currency: "NGN",
    redirect_url: `${origin}/api/payments/flutterwave/callback`,
    payment_options: "card,banktransfer,ussd",
    customer: {
      email: vendor.email || `${vendor.phone.replace("+", "")}@vendors.seeam.ng`,
      phonenumber: vendor.whatsapp ?? vendor.phone,
      name: vendor.business_name ?? "Seller",
    },
    customizations: { title: "SeeAm credits", description: `${bundle.credits} 3D ${bundle.credits === 1 ? "listing" : "listings"}` },
  });
  if (body.status !== "success" || !body.data?.link) throw new Error(body.message ?? "Could not start payment");
  return body.data.link;
}

async function flw<T>(path: string, post?: unknown): Promise<{ status?: string; message?: string; data?: T | null }> {
  const res = await fetch(`${config.flwApiUrl}${path}`, {
    method: post ? "POST" : "GET",
    headers: { Authorization: `Bearer ${config.flwSecretKey}`, "Content-Type": "application/json" },
    body: post ? JSON.stringify(post) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  return res.json();
}

export type PaymentResult = "paid" | "pending" | "failed";
type FlwTx = { status: string; tx_ref: string; amount: number; currency: string };

/** Only what Flutterwave's API says counts, never the redirect or webhook body. */
async function settle(d: FlwTx | null | undefined): Promise<PaymentResult> {
  if (!d) return "pending";
  if (d.status === "failed") return "failed";
  if (d.status !== "successful") return "pending";
  if (d.currency !== "NGN") return "failed";
  return (await markPaid(d.tx_ref, d.amount)) ? "paid" : "failed";
}

export async function verifyFlutterwave(transactionId: string): Promise<PaymentResult> {
  return settle((await flw<FlwTx>(`/transactions/${encodeURIComponent(transactionId)}/verify`)).data);
}

const MINUTE = 60_000;

/**
 * Called every minute: asks Flutterwave about payments nobody came back from (page closed,
 * slow bank transfer). Checks often for the first hour, then every 15 minutes for two days.
 */
export async function checkPendingPayments(now = Date.now()): Promise<number> {
  if (config.paymentsProvider !== "flutterwave") return 0;
  const pending = await list<PaymentRow>(col.payments().where("status", "==", "pending"));
  const slowTurn = Math.floor(now / MINUTE) % 15 === 0;
  let paid = 0;
  for (const p of pending) {
    const age = now - Date.parse(p.created_at);
    if (age < MINUTE || (age > 60 * MINUTE && !slowTurn)) continue;
    try {
      const { data } = await flw<FlwTx>(`/transactions/verify_by_reference?tx_ref=${encodeURIComponent(p.reference)}`);
      // A failed attempt can be retried on the same checkout, so only time closes a payment.
      if (data?.tx_ref === p.reference && (await settle(data)) === "paid") paid++;
      else if (age > 48 * 60 * MINUTE) await col.payments().doc(p.reference).update({ status: "expired" });
    } catch (e) {
      console.error("[payments] check failed", p.reference, (e as Error).message);
    }
  }
  return paid;
}

/** Idempotent: credits are added once per payment reference. */
export async function markPaid(reference: string, amountPaid: number): Promise<boolean> {
  return fdb().runTransaction(async (t) => {
    const ref = col.payments().doc(reference);
    const p = (await t.get(ref)).data() as PaymentRow | undefined;
    if (!p) return false;
    if (p.status === "successful") return true;
    if (amountPaid < p.amount_ngn) {
      t.update(ref, { status: "failed" });
      return false;
    }
    t.update(ref, { status: "successful" });
    await addCredits(p.vendor_id, p.credits, "purchase", p.reference, t);
    t.update(col.vendors().doc(p.vendor_id), { trial: 0 });
    return true;
  });
}

export async function creditsBought(vendorId: string): Promise<number> {
  const rows = await list<PaymentRow>(col.payments().where("vendor_id", "==", vendorId));
  return rows.filter((p) => p.status === "successful").reduce((n, p) => n + p.credits, 0);
}

export async function vendorPayments(vendorId: string) {
  const rows = await list<PaymentRow>(col.payments().where("vendor_id", "==", vendorId));
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20);
}
