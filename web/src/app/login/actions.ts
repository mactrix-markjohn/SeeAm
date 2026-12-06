"use server";

import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { addCredits } from "@/lib/credits";
import { col } from "@/lib/db";
import {
  createSession,
  destroySession,
  findOrCreateVendor,
  normalisePhone,
  sendOtp,
  verifyOtp,
} from "@/lib/auth";

export type LoginState = { step: "phone" | "code"; phone?: string; error?: string };

export async function requestCode(_: LoginState, form: FormData): Promise<LoginState> {
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  if (!phone) return { step: "phone", error: "Enter a valid phone number, e.g. 0803 123 4567" };
  try {
    await sendOtp(phone);
  } catch (e) {
    return { step: "phone", error: (e as Error).message };
  }
  return { step: "code", phone };
}

export async function confirmCode(_: LoginState, form: FormData): Promise<LoginState> {
  const phone = String(form.get("phone") ?? "");
  const code = String(form.get("code") ?? "");
  if (!(await verifyOtp(phone, code))) {
    return { step: "code", phone, error: "That code is wrong or has expired." };
  }
  const vendor = await findOrCreateVendor(phone);
  await createSession(vendor.id);
  redirect(vendor.business_name ? "/dashboard" : "/dashboard/profile");
}

const DEMO_PHONE = "+2340000000000";
const DEMO_MIN_CREDITS = 10;

/** Test mode only: log in without an SMS code as a demo shop that is also admin. */
export async function demoLogin() {
  if (!config.demoMode) redirect("/login");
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
  await createSession(vendor.id);
  redirect("/dashboard");
}

export async function logout() {
  await destroySession();
  redirect("/");
}
