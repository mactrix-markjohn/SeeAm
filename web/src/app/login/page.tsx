import { redirect } from "next/navigation";
import { currentVendor } from "@/lib/auth";
import { config } from "@/lib/config";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const vendor = await currentVendor();
  if (vendor) redirect(vendor.business_name ? "/dashboard" : "/welcome");
  return (
    <LoginForm
      firebase={{ apiKey: config.firebaseWebKey, authDomain: config.firebaseAuthDomain }}
      emulator={config.authEmulator}
      freeTries={config.freeTries}
      demo={config.demoMode && process.env.NODE_ENV !== "production"}
    />
  );
}
