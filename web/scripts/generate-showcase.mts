/**
 * Generates a showcase model on fal.ai: first a studio product photo from a text
 * description (Flux, about $0.03), then a 3D model from that photo (Hyper3D Rodin,
 * about $0.40), the same photo-to-3D step vendor listings use. Saves the photo too.
 * Usage: FAL_KEY=... npx tsx scripts/generate-showcase.mts <out.glb> "<prompt>" [image-url]
 * Costs about $0.40 per run. Never prints the key.
 */
import fs from "node:fs";

const [out, prompt, image] = process.argv.slice(2);
const key = process.env.FAL_KEY;
if (!key || !out || !prompt) {
  console.error("usage: FAL_KEY=... generate-showcase.mts <out.glb> <prompt> [image-url]");
  process.exit(2);
}
const headers = { Authorization: `Key ${key}`, "Content-Type": "application/json" };
const model = "fal-ai/hyper3d/rodin/v2.5";

let photo: string | undefined = image;
if (!photo) {
  const img = await fetch("https://fal.run/fal-ai/flux/dev", {
    method: "POST",
    headers,
    body: JSON.stringify({
      prompt: `${prompt}. Professional e-commerce product photo, the whole object in frame, three-quarter view from slightly above, plain light grey seamless studio background, soft even lighting, sharp focus, no text, no logo, no people`,
      image_size: "square_hd",
      num_images: 1,
    }),
  });
  const ij = (await img.json()) as { images?: { url: string }[]; detail?: unknown };
  photo = ij.images?.[0]?.url;
  if (!img.ok || !photo) {
    console.error("photo failed", img.status, JSON.stringify(ij.detail ?? ij).slice(0, 300));
    process.exit(1);
  }
  fs.writeFileSync(out.replace(/\.glb$/, ".jpg"), Buffer.from(await (await fetch(photo)).arrayBuffer()));
}

const sub = await fetch(`https://queue.fal.run/${model}`, {
  method: "POST",
  headers,
  body: JSON.stringify({
    prompt,
    image_urls: [photo],
    geometry_file_format: "glb",
    material: "PBR",
    quality: "medium",
    texture_delight: true,
  }),
});
const s = (await sub.json()) as { status_url?: string; response_url?: string; detail?: unknown };
if (!sub.ok || !s.status_url || !s.response_url) {
  console.error("submit failed", sub.status, JSON.stringify(s.detail ?? s).slice(0, 400));
  process.exit(1);
}
const t0 = Date.now();
for (;;) {
  await new Promise((r) => setTimeout(r, 8000));
  const st = (await (await fetch(s.status_url, { headers })).json()) as { status: string; error?: string };
  if (st.status === "COMPLETED") break;
  if (st.error) {
    console.error("failed", st.error);
    process.exit(1);
  }
  if (Date.now() - t0 > 15 * 60_000) {
    console.error("timed out");
    process.exit(1);
  }
}
const res = (await (await fetch(s.response_url, { headers })).json()) as Record<string, unknown>;
const url = (v: unknown) => (v as { url?: string } | undefined)?.url;
const glb = url(res.model_mesh) ?? url((res.model_urls as Record<string, unknown> | undefined)?.glb);
if (!glb) {
  console.error("no model in result", JSON.stringify(res).slice(0, 400));
  process.exit(1);
}
fs.writeFileSync(out, Buffer.from(await (await fetch(glb)).arrayBuffer()));
console.log(JSON.stringify({ out, seconds: Math.round((Date.now() - t0) / 1000), bytes: fs.statSync(out).size }));
