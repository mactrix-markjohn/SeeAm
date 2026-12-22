import { liveProductBySlugs, productUrl } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { baseUrl } from "@/lib/url";

/**
 * The room link: opens a live product straight in AR.
 * - Android: Google Scene Viewer, locked at true size.
 * - iPhone and others: the product page, which starts AR as soon as the model loads.
 */
// Different answer per phone: never cache it.
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store", Vary: "User-Agent" };

export async function GET(req: Request, ctx: RouteContext<"/ar/[vendor]/[product]">) {
  const { vendor: vs, product: ps } = await ctx.params;
  const origin = await baseUrl();
  const d = await liveProductBySlugs(vs, ps);
  const glb = storage.publicUrl(d?.job?.optimised_glb_path);
  if (!d || !glb) return new Response(null, { status: 302, headers: { Location: `${origin}/p/${vs}/${ps}`, ...NO_STORE } });

  const page = `${origin}${productUrl(d.vendor, d.product)}`;
  const ua = req.headers.get("user-agent") ?? "";
  const dbg = { "X-Seeam-Debug": JSON.stringify([...req.headers.keys()]).slice(0, 600) + "|" + ua.slice(0, 120) };
  if (/Android/i.test(ua)) {
    const params = new URLSearchParams({
      file: `${origin}${glb}`,
      mode: "ar_preferred",
      resizable: "false",
      title: d.product.name,
      link: page,
    });
    const intent =
      `intent://arvr.google.com/scene-viewer/1.2?${params}` +
      `#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;` +
      `S.browser_fallback_url=${encodeURIComponent(page)};end;`;
    return new Response(null, { status: 302, headers: { Location: intent, ...NO_STORE } });
  }
  return new Response(null, { status: 302, headers: { Location: `${page}?ar=1`, ...NO_STORE, ...dbg } });
}
