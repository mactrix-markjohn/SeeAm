import { createHmac, randomInt, randomBytes, timingSafeEqual } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { cookies } from "next/headers";
import { cache } from "react";
import { config } from "./config";
import { col, first, getById, newId, nowIso, type Vendor } from "./db";

const SESSION_COOKIE = "seeam_session";
const SESSION_DAYS = 30;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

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

function hash(value: string): string {
  return createHmac("sha256", config.sessionSecret).update(value).digest("hex");
}

export async function sendOtp(phone: string): Promise<void> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await col.otp().doc(phone).set({ code_hash: hash(phone + ":" + code), expires_at: Date.now() + OTP_TTL_MS, attempts: 0 });

  if (config.otpProvider === "termii" && config.termiiApiKey) {
    const res = await fetch("https://api.ng.termii.com/api/sms/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: config.termiiApiKey,
        to: phone.replace("+", ""),
        from: config.termiiSenderId,
        sms: `Your SeeAm code is ${code}. It expires in 10 minutes.`,
        type: "plain",
        channel: "dnd",
      }),
    });
    if (!res.ok) throw new Error("Could not send the code. Try again.");
  } else {
    console.log(`[otp] code for ${phone}: ${code}`);
  }
}

export async function verifyOtp(phone: string, code: string): Promise<boolean> {
  const ref = col.otp().doc(phone);
  const snap = await ref.get();
  const row = snap.data() as { code_hash: string; expires_at: number; attempts: number } | undefined;
  if (!row || row.expires_at < Date.now() || row.attempts >= OTP_MAX_ATTEMPTS) return false;
  const expected = Buffer.from(row.code_hash);
  const actual = Buffer.from(hash(phone + ":" + code.trim()));
  const ok = expected.length === actual.length && timingSafeEqual(expected, actual);
  if (ok) await ref.delete();
  else await ref.update({ attempts: FieldValue.increment(1) });
  return ok;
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
