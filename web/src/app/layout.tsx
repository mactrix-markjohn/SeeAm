import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Archivo } from "next/font/google";
import { baseUrl } from "@/lib/url";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  return { ...metadata, metadataBase: new URL(await baseUrl()) };
}

const metadata: Metadata = {
  title: { default: "SeeAm: see it at real size in your space", template: "%s | SeeAm" },
  description: "Sellers turn phone photos into true-to-size 3D. Buyers place the product in their own room before they buy.",
};

/** "light" (daylight, the default) or "dark" (evening showroom), chosen with the header switch. */
async function theme() {
  return (await cookies()).get("theme")?.value === "dark" ? "dark" : "light";
}

export async function generateViewport(): Promise<Viewport> {
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: (await theme()) === "dark" ? "#121317" : "#eeede8",
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme={await theme()} className={`${archivo.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
