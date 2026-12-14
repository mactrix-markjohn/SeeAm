/**
 * Paints the back of a model dark: every triangle whose face points backwards (-Z, the
 * glTF back) gets its area of the base-colour texture filled with dark plastic. For
 * generated models that copied a front image (a TV screen) onto their back.
 * Usage: npx tsx scripts/darken-back.mts in.glb out.glb
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import sharp from "sharp";

const [input, output] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);

for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION");
    const uv = prim.getAttribute("TEXCOORD_0");
    const tex = prim.getMaterial()?.getBaseColorTexture();
    if (!pos || !uv || !tex) continue;
    const img = tex.getImage();
    if (!img) continue;
    const { data, info } = await sharp(Buffer.from(img)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width;
    const H = info.height;
    const idx = prim.getIndices();
    const count = idx ? idx.getCount() : pos.getCount();
    const at = (i: number) => (idx ? idx.getScalar(i) : i);
    const p = [0, 0, 0];
    const q = [0, 0, 0];
    const r = [0, 0, 0];
    const t = [0, 0];
    let painted = 0;
    for (let f = 0; f < count; f += 3) {
      const [a, b, c] = [at(f), at(f + 1), at(f + 2)];
      pos.getElement(a, p);
      pos.getElement(b, q);
      pos.getElement(c, r);
      // Face normal z (cross product of two edges); negative = faces the back.
      const nz = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      const nx = (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]);
      const ny = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]);
      const len = Math.hypot(nx, ny, nz) || 1;
      if (nz / len > -0.5) continue;
      const tri = [a, b, c].map((v) => {
        uv.getElement(v, t);
        return [t[0] * W, t[1] * H];
      });
      const minX = Math.max(0, Math.floor(Math.min(...tri.map((v) => v[0])) - 1));
      const maxX = Math.min(W - 1, Math.ceil(Math.max(...tri.map((v) => v[0])) + 1));
      const minY = Math.max(0, Math.floor(Math.min(...tri.map((v) => v[1])) - 1));
      const maxY = Math.min(H - 1, Math.ceil(Math.max(...tri.map((v) => v[1])) + 1));
      const [[x0, y0], [x1, y1], [x2, y2]] = tri;
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(area) < 1e-9) continue;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area;
          const w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area;
          const w2 = 1 - w0 - w1;
          // A pixel of margin, so the filled areas have no light seams.
          const m = -1.5 / Math.max(maxX - minX, maxY - minY, 1);
          if (w0 >= m && w1 >= m && w2 >= m) {
            const o = (y * W + x) * 4;
            data[o] = 26;
            data[o + 1] = 26;
            data[o + 2] = 28;
            painted++;
          }
        }
      }
    }
    const mime = tex.getMimeType();
    const out = sharp(data, { raw: info });
    tex.setImage(new Uint8Array(mime === "image/png" ? await out.png().toBuffer() : await out.jpeg({ quality: 90 }).toBuffer()));
    console.log(JSON.stringify({ mesh: mesh.getName(), texture: `${W}x${H}`, paintedPixels: painted }));
  }
}
await io.write(output, doc);
