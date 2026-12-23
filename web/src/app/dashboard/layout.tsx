import Link from "next/link";
import { redirect } from "next/navigation";
import { currentVendor } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { ShopAvatar } from "@/components/ShopAvatar";
import { storage } from "@/lib/storage";
import { DashNav } from "./DashNav";
import { ThemeToggle } from "@/components/ThemeToggle";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const vendor = await currentVendor();
  if (!vendor) redirect("/login");
  // New vendors set up their shop before anything else.
  if (!vendor.business_name) redirect("/welcome");

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-20 bg-floor/92 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-5 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex items-center justify-between gap-3 pb-1.5">
            <Logo href="/dashboard" size={22} />
            <div className="flex items-center gap-3">
              <ThemeToggle className="-mr-1" />
              <Link href="/dashboard/credits" className="tag min-h-9 border border-line-strong px-3 text-[14px] text-ink no-underline hover:border-brass">
                <span className="figure text-[19px] text-brass">{vendor.credit_balance}</span>
                {vendor.trial ? (vendor.credit_balance === 1 ? "free try" : "free tries") : vendor.credit_balance === 1 ? "credit" : "credits"}
              </Link>
              <Link href="/dashboard/profile" aria-label="Shop profile" className="rounded-full">
                <ShopAvatar name={vendor.business_name ?? "My shop"} logo={storage.publicUrl(vendor.logo_path)} size={36} />
              </Link>
            </div>
          </div>
          <DashNav admin={!!vendor.is_admin} trial={!!vendor.trial} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-5 pt-6 pb-16 sm:px-6">{children}</main>
    </div>
  );
}
