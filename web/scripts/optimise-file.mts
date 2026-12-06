/** Usage: npx tsx scripts/optimise-file.ts in.glb out.glb H W D (cm) */
import fs from "node:fs";
import { optimiseModel } from "../src/lib/optimize";

const [input, output, h, w, d] = process.argv.slice(2);
const raw = fs.readFileSync(input);
const t = Date.now();
const res = await optimiseModel(raw, { heightCm: +h, widthCm: +w, depthCm: +d });
fs.writeFileSync(output, res.glb);
console.log(JSON.stringify({ inBytes: raw.length, outBytes: res.bytes, faces: res.faces, textureSize: res.textureSize, flags: res.flags, report: res.report, ms: Date.now() - t }, null, 2));
