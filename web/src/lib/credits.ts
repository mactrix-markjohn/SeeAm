import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { col, fdb, list, newId, nowIso, type ModelJob, type Vendor } from "./db";

/**
 * Credits move only through this ledger so balances can be audited.
 * Pass a transaction to combine with other writes (reads must already be done).
 */
export async function addCredits(vendorId: string, delta: number, reason: string, ref?: string, tx?: Transaction) {
  const write = (t: Transaction, balance: number) => {
    if (delta < 0 && balance + delta < 0) throw new Error("Not enough credits");
    t.update(col.vendors().doc(vendorId), { credit_balance: FieldValue.increment(delta) });
    t.set(col.ledger().doc(newId()), { vendor_id: vendorId, delta, reason, ref: ref ?? null, created_at: nowIso() });
  };
  if (tx) {
    // Caller has read the vendor already; balance checks happen in the caller.
    write(tx, Number.POSITIVE_INFINITY);
    return;
  }
  await fdb().runTransaction(async (t) => {
    const snap = await t.get(col.vendors().doc(vendorId));
    write(t, (snap.data() as Vendor | undefined)?.credit_balance ?? 0);
  });
}

export async function generationsToday(vendorId: string): Promise<number> {
  const since = new Date(Date.now() - 86400_000).toISOString();
  const jobs = await list<ModelJob>(col.jobs().where("vendor_id", "==", vendorId));
  // Admin model comparisons don't count against the vendor's daily cap.
  return jobs.filter((j) => j.created_at >= since && j.kind !== "experiment").length;
}
