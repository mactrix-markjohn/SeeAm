import { liveProductBySlugs, productUrl } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { baseUrl } from "@/lib/url";

/**
 * The room link: opens a live product straight in AR.
 * - Android: Google Scene Viewer, locked at true size.
 * - iPhone and others: the product page, which starts AR as soon as the model loads.
 */
export async function GET(req: Request, ctx: RouteContext<"/ar/[vendor]/[product]">) {
  const { vendor: vs, product: ps } = await ctx.params;
  const origin = await baseUrl();
  const d = await liveProductBySlugs(vs, ps);
  const glb = storage.publicUrl(d?.job?.optimised_glb_path);
  if (!d || !glb) return Response.redirect(`${origin}/p/${vs}/${ps}`, 302);

  const page = `${origin}${productUrl(d.vendor, d.product)}`;
  const ua = req.headers.get("user-agent") ?? "";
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
    return new Response(null, { status: 302, headers: { Location: intent, "Cache-Control": "no-store" } });
  }
  return Response.redirect(`${page}?ar=1`, 302);
}
