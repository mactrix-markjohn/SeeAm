import { createHmac, randomBytes } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { cookies } from "next/headers";
import { cache } from "react";
import { config } from "./config";
import { addCredits } from "./credits";
import { col, fdb, first, firebaseApp, getById, newId, nowIso, type Vendor } from "./db";

const SESSION_COOKIE = "seeam_session";
const SESSION_DAYS = 30;
/** The owner's shop, used for demos and filming. */
export const DEMO_PHONE = "+2340000000000";
const DEMO_MIN_CREDITS = 10;

/** Normalise Nigerian numbers to E.164 (+234...). Returns null if invalid. */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  let n = digits;
  if (n.startsWith("+")) n = n.slice(1);
  if (n.startsWith("0") && n.length === 11) n = "234" + n.slice(1);
  if (n.length === 10 && /^[789]/.test(n)) n = "234" + n;
  if (!/^\d{10,15}$/.test(n)) return null;
  return "+" + n;
}

/** "v2" ended every session from when the demo shop was open to anyone. */
function hash(value: string): string {
  return createHmac("sha256", config.sessionSecret).update("v2:" + value).digest("hex");
}

export async function findOrCreateVendor(phone: string): Promise<Vendor> {
  let vendor = await first<Vendor>(col.vendors().where("phone", "==", phone));
  if (!vendor) {
    const id = newId();
    const row: Omit<Vendor, "id"> = {
      phone,
      whatsapp: phone,
      email: null,
      business_name: null,
      slug: null,
      logo_path: null,
      city: null,
      instagram: null,
      website: null,
      credit_balance: 0,
      is_admin: 0,
      created_at: nowIso(),
    };
    await col.vendors().doc(id).set(row);
    vendor = { ...row, id };
  }
  if (config.adminPhones.includes(phone) && !vendor.is_admin) {
    await col.vendors().doc(vendor.id).update({ is_admin: 1 });
    vendor.is_admin = 1;
  }
  return vendor;
}

/** The demo shop, topped up and with admin rights. */
export async function openDemoShop(): Promise<Vendor> {
  const vendor = await findOrCreateVendor(DEMO_PHONE);
  await col.vendors().doc(vendor.id).update({
    is_admin: 1,
    business_name: vendor.business_name ?? "Demo Furniture Store",
    slug: vendor.slug ?? "demo-store",
    city: vendor.city ?? "Lekki, Lagos",
  });
  if (vendor.credit_balance < DEMO_MIN_CREDITS) {
    await addCredits(vendor.id, DEMO_MIN_CREDITS - vendor.credit_balance, "demo_topup");
  }
  return vendor;
}

/**
 * Checks the token Google sign-in gave the browser and returns that person's shop,
 * made with their free tries the first time. The owner's accounts open the demo shop.
 */
export async function vendorFromGoogle(idToken: string): Promise<Vendor> {
  const token = await getAuth(firebaseApp()).verifyIdToken(idToken);
  // Other apps share this Firebase project, so only a fresh Google sign-in counts.
  if (token.firebase.sign_in_provider !== "google.com" || !token.email || !token.email_verified) {
    throw new Error("Not a verified Google account");
  }
  if (Date.now() / 1000 - token.auth_time > 10 * 60) throw new Error("Sign-in is too old");
  const email = token.email.toLowerCase();
  if (config.ownerEmails.includes(email)) return openDemoShop();

  const ref = col.vendors().doc(`g_${token.uid}`);
  return fdb().runTransaction(async (t) => {
    const snap = await t.get(ref);
    if (snap.exists) return { ...snap.data(), id: ref.id } as Vendor;
    const row: Omit<Vendor, "id"> = {
      phone: "",
      whatsapp: null,
      email,
      business_name: null,
      slug: null,
      logo_path: null,
      city: null,
      instagram: null,
      website: null,
      credit_balance: config.freeTries,
      is_admin: 0,
      trial: 1,
      photo_uploads: 0,
      created_at: nowIso(),
    };
    t.set(ref, row);
    t.set(col.ledger().doc(newId()), { vendor_id: ref.id, delta: config.freeTries, reason: "free_tries", ref: null, created_at: nowIso() });
    return { ...row, id: ref.id };
  });
}

export async function createSession(vendorId: string): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const expires = Date.now() + SESSION_DAYS * 86400_000;
  await col.sessions().doc(hash(token)).set({ vendor_id: vendorId, expires_at: expires });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expires),
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await col.sessions().doc(hash(token)).delete();
  store.delete(SESSION_COOKIE);
}

/** The logged-in vendor, cached for the length of one request. */
export const currentVendor = cache(async (): Promise<Vendor | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = (await col.sessions().doc(hash(token)).get()).data() as
    | { vendor_id: string; expires_at: number }
    | undefined;
  if (!session || session.expires_at < Date.now()) return null;
  return getById<Vendor>(col.vendors(), session.vendor_id);
});
