import { randomBytes } from "node:crypto";
import { config } from "./config";
import { addCredits } from "./credits";
import { col, fdb, list, nowIso, type Vendor } from "./db";

/** PB-3: proposed bundles (the PRD leaves final discounts open). */
export const BUNDLES = [
  { credits: 1, priceNgn: config.pricePerCreditNgn },
  { credits: 5, priceNgn: 7_000 },
  { credits: 20, priceNgn: 26_000 },
];

type PaymentRow = { id: string; vendor_id: string; reference: string; amount_ngn: number; credits: number; status: string };

/** Without a real payment provider credits are free, so only local work and the owner may "buy" them. */
export const canBuy = (v: Vendor) => config.paymentsProvider === "flutterwave" || process.env.NODE_ENV !== "production" || !!v.is_admin;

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
    return `/dashboard/credits?paid=${reference}`;
  }

  const res = await fetch("https://api.flutterwave.com/v3/payments", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.flwSecretKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      tx_ref: reference,
      amount: bundle.priceNgn,
      currency: "NGN",
      redirect_url: `${origin}/api/payments/flutterwave/callback`,
      payment_options: "card,banktransfer,ussd",
      customer: {
        email: vendor.email || `${vendor.phone.replace("+", "")}@vendors.seeam.ng`,
        phonenumber: vendor.phone,
        name: vendor.business_name ?? vendor.phone,
      },
      customizations: { title: "SeeAm listing credits", description: `${bundle.credits} 3D listing credit(s)` },
    }),
  });
  const body = (await res.json()) as { status: string; data?: { link: string }; message?: string };
  if (!res.ok || body.status !== "success" || !body.data?.link) {
    throw new Error(body.message ?? "Could not start payment");
  }
  return body.data.link;
}

/** Verify with Flutterwave's API, never trust the redirect or webhook body alone. */
export async function verifyFlutterwave(transactionId: string): Promise<boolean> {
  const res = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`, {
    headers: { Authorization: `Bearer ${config.flwSecretKey}` },
  });
  const body = (await res.json()) as {
    status: string;
    data?: { status: string; tx_ref: string; amount: number; currency: string };
  };
  const d = body.data;
  if (body.status !== "success" || !d || d.status !== "successful" || d.currency !== "NGN") return false;
  return markPaid(d.tx_ref, d.amount);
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

export async function vendorPayments(vendorId: string) {
  const rows = await list<PaymentRow & { created_at: string }>(col.payments().where("vendor_id", "==", vendorId));
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20);
}
