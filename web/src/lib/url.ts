import { headers } from "next/headers";
import { config } from "./config";

/**
 * Public base URL for links, share URLs and Open Graph tags.
 * If APP_URL points at a real domain it wins; otherwise the URL comes from the
 * request, so the app works behind a tunnel or any host without config.
 */
export async function baseUrl(): Promise<string> {
  if (!/localhost|127\.0\.0\.1/.test(config.appUrl)) return config.appUrl;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return config.appUrl;
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
