import Link from "next/link";
import { redirect } from "next/navigation";
import { currentVendor } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { logout } from "../login/actions";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const vendor = await currentVendor();
  if (!vendor) redirect("/login");

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-3">
          <Logo compact />
          <nav className="-mr-2 flex items-center overflow-x-auto text-sm font-medium">
            <Link href="/dashboard" className="rounded-lg px-2.5 py-2 hover:bg-line/50">Products</Link>
            <Link href="/dashboard/credits" className="rounded-lg px-2.5 py-2 hover:bg-line/50">
              Credits <span className="ml-1 rounded-full bg-brand-soft px-2 py-0.5 text-brand">{vendor.credit_balance}</span>
            </Link>
            <Link href="/dashboard/profile" className="hidden rounded-lg px-2.5 py-2 hover:bg-line/50 sm:block">Profile</Link>
            {vendor.is_admin ? (
              <Link href="/admin" className="rounded-lg px-2.5 py-2 hover:bg-line/50">Admin</Link>
            ) : null}
            <form action={logout}>
              <button className="rounded-lg px-2.5 py-2 text-muted hover:bg-line/50">Log out</button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-6">{children}</main>
    </div>
  );
}
