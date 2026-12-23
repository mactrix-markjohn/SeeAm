"use server";

import { after } from "next/server";
import { normalisePhone } from "@/lib/auth";
import { config } from "@/lib/config";
import { saveSignup, syncSignups } from "@/lib/signups";
import { SELLS } from "./options";

export type JoinState = {
  groupUrl?: string;
  errors?: { name?: string; phone?: string; sells?: string; form?: string };
  values?: { name: string; phone: string; sells: string[] };
};

/** Accepts 0803…, 803…, +234 803… and +234 0803…; other countries' numbers need the +. */
function whatsappNumber(input: string): string | null {
  const phone = normalisePhone(input)?.replace(/^\+2340/, "+234") ?? null;
  if (phone?.startsWith("+234")) return /^\+234[789]\d{9}$/.test(phone) ? phone : null;
  return phone && input.trim().startsWith("+") ? phone : null;
}

export async function join(_: JoinState, form: FormData): Promise<JoinState> {
  const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const typed = String(form.get("phone") ?? "").slice(0, 40);
  const sells = SELLS.filter((s) => form.getAll("sells").includes(s));
  const phone = whatsappNumber(typed);

  const errors: JoinState["errors"] = {};
  if (!name) errors.name = "Enter your name or your shop’s name.";
  if (!phone) errors.phone = "Check the number. It should look like 0803 123 4567.";
  if (!sells.length) errors.sells = "Pick at least one.";
  const values = { name, phone: typed, sells };
  if (!phone || Object.keys(errors).length) return { errors, values };

  // Hidden field that only bots fill in.
  if (form.get("website")) return { groupUrl: "/" };

  const source = String(form.get("source") ?? "").replace(/[^\w.-]/g, "").slice(0, 40) || null;
  try {
    await saveSignup({ name, phone, sells, source });
  } catch (e) {
    console.error("[join] save failed:", (e as Error).message);
    return { errors: { form: "That didn’t save. Check your connection and try again." }, values };
  }
  after(syncSignups);
  return { groupUrl: config.whatsappGroupUrl };
}
