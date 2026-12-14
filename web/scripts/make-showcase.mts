/**
 * Builds the landing page's showcase models from source glTF files.
 * Usage: npx tsx scripts/make-showcase.mts <in.gltf> <out.glb> [<in.gltf> <out.glb> ...]
 * LONG_FRONT=1 turns each model so its longer floor side faces the viewer (tables, sofas).
 * KEEP=a,b keeps only the scene's top-level parts with those names (files with variants side by side).
 * SCALE=2 scales the model evenly (proportions unchanged) when a sample file is not at real size.
 * DIMS=170,215,135 sets width, depth, height in cm (stretching each axis up to 40%, as listings allow).
 * FIT=w:96 scales evenly so one dimension (w, d or h) is that many cm (e.g. a 43-inch TV is 96 cm wide).
 * Each model keeps its own real size (from its bounding box) and goes through the
 * same optimiser as vendor listings, so the showcase shows the real pipeline output.
 */
import fs from "node:fs";
import { getBounds, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { optimiseModel } from "../src/lib/optimize";

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const [input, output] = [args[i], args[i + 1]];
  const doc = await io.read(input);
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  if (process.env.KEEP) {
    const keep = process.env.KEEP.split(",");
    for (const n of scene.listChildren()) if (!keep.includes(n.getName())) n.dispose();
  }
  const { min, max } = getBounds(scene);
  const cm = (k: number) => Math.round((max[k] - min[k]) * 1000) / 10;
  let k = Number(process.env.SCALE ?? 1);
  if (process.env.FIT) {
    const [axis, cmWanted] = process.env.FIT.split(":");
    k = Number(cmWanted) / cm({ w: 0, h: 1, d: 2 }[axis as "w" | "h" | "d"]);
  }
  let [w, h, d] = [cm(0) * k, cm(1) * k, cm(2) * k].map((v) => Math.round(v * 10) / 10);
  if (process.env.DIMS) [w, d, h] = process.env.DIMS.split(",").map(Number);
  // The optimiser turns the model a quarter when the entered width:depth ratio asks for it.
  if (process.env.LONG_FRONT === "1" && d > w) [w, d] = [d, w];
  const raw = await io.writeBinary(doc);
  const res = await optimiseModel(Buffer.from(raw), { heightCm: h, widthCm: w, depthCm: d });
  fs.writeFileSync(output, res.glb);
  console.log(JSON.stringify({ output, w, h, d, kb: Math.round(res.bytes / 1024), faces: res.faces, final: res.report.finalSizeCm, mode: res.report.mode, flags: res.flags }));
}
