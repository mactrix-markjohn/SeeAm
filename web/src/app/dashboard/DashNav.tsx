"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function DashNav({ admin, trial }: { admin: boolean; trial: boolean }) {
  const path = usePathname();
  const items: [string, string][] = [
    ["/dashboard", "Products"],
    ["/dashboard/credits", trial ? "Free tries" : "Credits"],
    ["/dashboard/profile", "Shop profile"],
  ];
  if (admin) items.push(["/admin", "Admin"]);
  const active = (href: string) => (href === "/dashboard" ? path === href || path.startsWith("/dashboard/products") : path.startsWith(href));

  return (
    <nav aria-label="Dashboard" className="-mx-5 flex gap-6 overflow-x-auto border-b border-line px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
      {items.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={active(href) ? "page" : undefined}
          className={`-mb-px flex min-h-11 shrink-0 items-center border-b-2 text-[15px] font-medium no-underline transition-colors ${
            active(href) ? "border-brass text-ink" : "border-transparent text-ink-2 hover:text-ink"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
