import { liveProductBySlugs, productUrl } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { baseUrl } from "@/lib/url";

/**
 * The room link: opens a live product straight in AR.
 * - Android: Google Scene Viewer, locked at true size.
 * - iPhone and others: the product page, which starts AR as soon as the model loads.
 * The hosting CDN hides the browser's user agent from the server, so the
 * phone picks the route itself in a tiny page.
 */
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const js = (s: string) => JSON.stringify(s).replace(/</g, "\\u003c");

export async function GET(_req: Request, ctx: RouteContext<"/ar/[vendor]/[product]">) {
  const { vendor: vs, product: ps } = await ctx.params;
  const origin = await baseUrl();
  const d = await liveProductBySlugs(vs, ps);
  const glb = storage.publicUrl(d?.job?.optimised_glb_path);
  if (!d || !glb) {
    return new Response(null, { status: 302, headers: { Location: `${origin}/p/${vs}/${ps}`, "Cache-Control": "no-store" } });
  }

  const page = `${origin}${productUrl(d.vendor, d.product)}`;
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
  const name = esc(d.product.name);

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${name} in your space</title>
<style>
body{margin:0;min-height:100svh;display:grid;place-items:center;background:#f2f0ea;color:#121317;font:16px/1.45 system-ui,sans-serif;text-align:center}
main{padding:24px;max-width:340px}
a.go{display:block;margin-top:18px;padding:15px 18px;border-radius:12px;background:#c9973a;color:#121317;font-weight:600;text-decoration:none}
a.page{display:block;margin-top:12px;color:#5b5d63}
</style></head>
<body><main>
<p><strong>${name}</strong></p>
<p>Opening it in your space&hellip;</p>
<a class="go" id="go" href="${esc(page)}?ar=1">See it in your space</a>
<a class="page" href="${esc(page)}">See the product page</a>
</main>
<script>
(function(){
  var intent=${js(intent)}, page=${js(page)};
  var go=document.getElementById("go");
  if(/Android/i.test(navigator.userAgent)){ go.href=intent; location.replace(intent); }
  else { location.replace(page+"?ar=1"); }
})();
</script>
</body></html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
