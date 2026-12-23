"use server";

import { redirect } from "next/navigation";
import { createSession, destroySession, openDemoShop, vendorFromGoogle } from "@/lib/auth";
import { config } from "@/lib/config";

/** Finishes Google sign-in. Returns an error to show, or goes to the shop. */
export async function googleLogin(idToken: string): Promise<{ error: string }> {
  let ready: boolean;
  try {
    const vendor = await vendorFromGoogle(String(idToken));
    await createSession(vendor.id);
    ready = !!vendor.business_name;
  } catch (e) {
    console.error("[login] google sign-in failed:", (e as Error).message);
    return { error: "Google sign-in didn’t finish. Try again." };
  }
  redirect(ready ? "/dashboard" : "/welcome");
}

/** Local work only: open the demo shop without Google. */
export async function demoLogin() {
  if (!config.demoMode || process.env.NODE_ENV === "production") redirect("/login");
  const vendor = await openDemoShop();
  await createSession(vendor.id);
  redirect("/dashboard");
}

export async function logout() {
  await destroySession();
  redirect("/");
}
