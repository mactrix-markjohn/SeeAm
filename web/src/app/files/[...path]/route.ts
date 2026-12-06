import { Readable } from "node:stream";
import { currentVendor } from "@/lib/auth";
import { contentTypeFor, storage } from "@/lib/storage";

/**
 * Serves files from Cloud Storage. Public files (models, posters, logos) get
 * long immutable cache headers so the App Hosting CDN caches them.
 * Raw Tripo output is never served; vendor photos only to their owner or an admin.
 */
export async function GET(_req: Request, ctx: RouteContext<"/files/[...path]">) {
  const { path: parts } = await ctx.params;
  const key = parts.map(decodeURIComponent).join("/");
  if (key.includes("..")) return new Response("Not found", { status: 404 });
  const isPublic = key.startsWith("logos/") || (key.startsWith("models/") && !/\/(raw\.glb|preview\.\w+)$/.test(key));
  if (!isPublic) {
    const vendor = key.startsWith("photos/") ? await currentVendor() : null;
    if (!vendor || (vendor.id !== parts[1] && !vendor.is_admin)) return new Response("Not found", { status: 404 });
  }
  const stat = await storage.stat(key);
  if (!stat) return new Response("Not found", { status: 404 });
  return new Response(Readable.toWeb(storage.stream(key)) as ReadableStream, {
    headers: {
      "Content-Type": contentTypeFor(key),
      "Content-Length": String(stat.size),
      // Keys contain a version, so files never change in place.
      "Cache-Control": isPublic ? "public, max-age=31536000, immutable" : "private, max-age=3600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
