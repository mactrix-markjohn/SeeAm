import { Document, NodeIO, getBounds, type Scene } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dedup,
  draco,
  flatten,
  join,
  prune,
  simplify,
  textureCompress,
  weld,
} from "@gltf-transform/functions";
import draco3d from "draco3dgltf";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { config } from "./config";

/**
 * GN-4 / DM-3 / DM-4: turn a raw Tripo GLB into a true-to-size, light model.
 *
 * - glTF units are metres, Y is up and the front faces +Z (what
 *   <model-viewer> and the AR viewers expect).
 * - Width = X, height = Y, depth = Z.
 * - Textures stay JPEG/PNG and geometry uses Draco, because Android Scene
 *   Viewer reads the GLB itself and its support for WebP/KTX2/meshopt is not
 *   guaranteed. Revisit after the phase 0 device tests.
 */

export type Dimensions = { heightCm: number; widthCm: number; depthCm: number };

/**
 * Tripo outputs face +X; the AR viewers expect the front on +Z. The base turn
 * comes from TRIPO_FRONT_AXIS and an admin can add 90° steps per product.
 */
const FRONT_AXIS_TURN: Record<string, number> = { "+z": 0, "+x": -90, "-z": 180, "-x": 90 };

/** A side under this share of the longest one is too thin to set the scale. */
const THIN_SIDE = 0.15;
/** How far the sides may disagree and still be brought to the entered size. */
const MAX_SPREAD = 1.35;

export type ScaleReport = {
  rawSizeM: [number, number, number];
  finalSizeCm: [number, number, number];
  targetCm: [number, number, number];
  axisScale: [number, number, number];
  /** How far each final side is from the entered one (0 = exactly as entered). */
  deviation: [number, number, number];
  mode: "per-axis" | "uniform";
};

export type OptimiseResult = {
  glb: Uint8Array;
  bytes: number;
  faces: number;
  textureSize: number;
  report: ScaleReport;
  flags: string[];
};

let ioPromise: Promise<NodeIO> | null = null;
function getIO(): Promise<NodeIO> {
  if (!ioPromise) {
    ioPromise = (async () => {
      await MeshoptDecoder.ready;
      await MeshoptEncoder.ready;
      return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
        "draco3d.decoder": await draco3d.createDecoderModule(),
        "draco3d.encoder": await draco3d.createEncoderModule(),
        "meshopt.decoder": MeshoptDecoder,
        "meshopt.encoder": MeshoptEncoder,
      });
    })();
  }
  return ioPromise;
}

/**
 * The product's body: full height, but width and depth ignore the outermost
 * 1% of the surface on each side, so loose straps, cables and stray bits
 * lying beside it don't count as its size. Vendors measure the body.
 */
export function bodyBounds(scene: Scene, trim = 0.01): { min: number[]; max: number[] } {
  const full = getBounds(scene);
  const xs: number[] = [];
  const zs: number[] = [];
  const v = [0, 0, 0];
  scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        xs.push(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]);
        zs.push(m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
      }
    }
  });
  if (xs.length < 200) return full;
  const f64 = (a: number[]) => Float64Array.from(a).sort();
  const sx = f64(xs);
  const sz = f64(zs);
  const at = (a: Float64Array, p: number) => a[Math.round(p * (a.length - 1))];
  return {
    min: [at(sx, trim), full.min[1], at(sz, trim)],
    max: [at(sx, 1 - trim), full.max[1], at(sz, 1 - trim)],
  };
}

/**
 * Base turn from TRIPO_FRONT_AXIS, plus 90° when that makes the footprint fit
 * the vendor's width:depth better. Square-ish items keep the base turn.
 * Front/back (180°) can't be told from the box; admins fix that with "Rotate".
 */
export function autoTurnDeg(bounds: { min: number[]; max: number[] }, dims: Dimensions): number {
  const base = FRONT_AXIS_TURN[config.tripoFrontAxis] ?? 0;
  const x = bounds.max[0] - bounds.min[0];
  const z = bounds.max[2] - bounds.min[2];
  const target = dims.widthCm / dims.depthCm;
  if (Math.abs(Math.log(target)) < Math.log(1.15) || !(x > 0 && z > 0)) return base;
  // A quarter turn swaps the X and Z extents.
  const keepX = base % 180 === 0 ? x / z : z / x;
  const err = (r: number) => Math.abs(Math.log(r / target));
  return err(1 / keepX) < err(keepX) ? base + 90 : base;
}

/** Rescale so the bounding box matches the vendor's measurements, then sit it on the floor. */
export function rescaleToDimensions(doc: Document, dims: Dimensions, extraTurnDeg = 0): ScaleReport {
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  if (!scene) throw new Error("Model has no scene");

  // Turn the model so its front faces +Z, before measuring it. Tripo's
  // single-image and multiview models don't lie the same way, so pick the
  // quarter turn whose footprint matches the entered width:depth best.
  const turnDeg = autoTurnDeg(bodyBounds(scene), dims) + extraTurnDeg;
  const turn = turnDeg * (Math.PI / 180);
  const orient = doc.createNode("SeeAmOrient");
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    orient.addChild(child);
  }
  orient.setRotation([0, Math.sin(turn / 2), 0, Math.cos(turn / 2)]);
  scene.addChild(orient);

  const { min, max } = bodyBounds(scene);
  const raw: [number, number, number] = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  if (raw.some((v) => !(v > 0))) throw new Error("Model has empty bounds");

  const target: [number, number, number] = [
    dims.widthCm / 100,
    dims.heightCm / 100,
    dims.depthCm / 100,
  ];
  const axis = target.map((t, i) => t / raw[i]) as [number, number, number];
  // The size the vendor enters is the size customers see. Models from photos
  // are often a few percent off in one direction, so each side is brought to
  // its measurement.
  //
  // When the sides disagree by more than MAX_SPREAD the numbers don't fit the
  // photos (a pot measured without its handles), and forcing them would squash
  // the product. Then it keeps its shape, no side smaller than entered, and the
  // vendor is told which measurement to check. Thin sides (a painting's 4 cm
  // depth) don't count here: a few millimetres would decide everything.
  const largest = Math.max(...target);
  const main = axis.filter((_, i) => target[i] >= largest * THIN_SIDE);
  const base = Math.max(...main);
  const fits = base / Math.min(...main) <= MAX_SPREAD;
  const scale = axis.map((s, i) => {
    if (target[i] < largest * THIN_SIDE) return Math.min(base * 2, Math.max(base / 2, s));
    return fits ? s : base;
  }) as [number, number, number];
  const deviation = axis.map((s, i) => Math.abs(scale[i] / s - 1)) as [number, number, number];

  const root = doc.createNode("SeeAmRoot");
  scene.removeChild(orient);
  root.addChild(orient);
  scene.addChild(root);

  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  root.setScale(scale);
  root.setTranslation([-cx * scale[0], -min[1] * scale[1], -cz * scale[2]]);

  const after = bodyBounds(scene);
  return {
    rawSizeM: raw,
    finalSizeCm: [0, 1, 2].map((i) => round((after.max[i] - after.min[i]) * 100)) as [
      number,
      number,
      number,
    ],
    targetCm: [dims.widthCm, dims.heightCm, dims.depthCm],
    axisScale: scale.map(round4) as [number, number, number],
    deviation: deviation.map(round4) as [number, number, number],
    mode: fits ? "per-axis" : "uniform",
  };
}

function countFaces(doc: Document): number {
  let faces = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute("POSITION");
      faces += Math.floor((idx ? idx.getCount() : pos?.getCount() ?? 0) / 3);
    }
  }
  return faces;
}

function hasTransparency(doc: Document): boolean {
  return doc
    .getRoot()
    .listMaterials()
    .some((m) => m.getAlphaMode() !== "OPAQUE");
}

async function encode(raw: Uint8Array, dims: Dimensions, textureSize: number, turnDeg: number) {
  const io = await getIO();
  const doc = await io.readBinary(raw);
  await doc.transform(dedup(), prune(), flatten(), join(), weld());
  // Some providers return 100k+ faces; keep phones fast (PRD: under 5 MB).
  const rawFaces = countFaces(doc);
  if (rawFaces > config.maxFaces) {
    await MeshoptSimplifier.ready;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: config.maxFaces / rawFaces, error: 0.002 }), prune());
  }
  const report = rescaleToDimensions(doc, dims, turnDeg);
  const faces = countFaces(doc);
  await doc.transform(
    textureCompress({
      encoder: sharp,
      targetFormat: hasTransparency(doc) ? "png" : "jpeg",
      resize: [textureSize, textureSize],
      quality: 82,
    }),
    prune(),
    draco({ method: "edgebreaker" }),
  );
  const glb = await io.writeBinary(doc);
  return { glb, report, faces };
}

export async function optimiseModel(raw: Uint8Array, dims: Dimensions, turnDeg = 0): Promise<OptimiseResult> {
  const flags: string[] = [];
  let result: Awaited<ReturnType<typeof encode>> | null = null;
  let textureSize = 2048;

  // GN-5: shrink textures until the file fits the target size.
  for (const size of [2048, 1536, 1024, 768]) {
    textureSize = size;
    result = await encode(raw, dims, size, turnDeg);
    if (result.glb.byteLength <= config.targetModelBytes) break;
  }
  if (!result) throw new Error("Optimisation produced no output");

  if (result.glb.byteLength > config.maxModelBytes) flags.push("file_too_large");
  if (result.report.deviation.some((d) => d > config.proportionTolerance)) flags.push("size_differs_from_entry");

  return {
    glb: result.glb,
    bytes: result.glb.byteLength,
    faces: result.faces,
    textureSize,
    report: result.report,
    flags,
  };
}

/**
 * GN-6: a square poster with a transparent background (the product page lays
 * it on its own spotlit floor), and a 1200x630 card for WhatsApp/Open Graph on
 * the showroom floor colour with a soft spotlight.
 */
export async function makePosters(preview: Buffer): Promise<{ poster: Buffer; og: Buffer }> {
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  const poster = await sharp(preview)
    .ensureAlpha()
    .resize(1024, 1024, { fit: "contain", background: clear })
    .webp({ quality: 82, alphaQuality: 90 })
    .toBuffer();
  const inner = await sharp(preview).ensureAlpha().resize(620, 560, { fit: "contain", background: clear }).png().toBuffer();
  const spot = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><radialGradient id="g" cx="50%" cy="58%" r="55%"><stop offset="0" stop-color="#fff0d2" stop-opacity=".16"/><stop offset=".6" stop-color="#fff0d2" stop-opacity=".05"/><stop offset="1" stop-color="#fff0d2" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="630" fill="#121317"/><rect width="1200" height="630" fill="url(#g)"/></svg>`,
  );
  const og = await sharp(spot)
    .composite([{ input: inner, top: 45, left: 290 }])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  return { poster, og };
}

/** PU-3: basic photo checks (resolution, darkness, blur). */
export async function checkPhoto(buf: Buffer): Promise<{
  width: number;
  height: number;
  score: number;
  warnings: string[];
}> {
  const img = sharp(buf).rotate();
  const meta = await img.metadata();
  const width = meta.autoOrient?.width ?? meta.width ?? 0;
  const height = meta.autoOrient?.height ?? meta.height ?? 0;
  const warnings: string[] = [];

  if (Math.min(width, height) < 1024) warnings.push("Low resolution: use at least 1024 px on the short side.");

  const small = img.clone().resize(512, 512, { fit: "inside" }).greyscale();
  const stats = await small.clone().stats();
  const brightness = stats.channels[0].mean;
  if (brightness < 60) warnings.push("Photo looks dark. Add light or move near a window.");

  // Variance of a Laplacian-filtered image: low variance = blurry.
  const lap = await small
    .clone()
    .convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 })
    .stats();
  const sharpness = lap.channels[0].stdev;
  if (sharpness < 6) warnings.push("Photo looks blurry. Hold the phone still and tap to focus.");

  const score = Math.max(0, 1 - warnings.length * 0.34);
  return { width, height, score, warnings };
}

const round = (v: number) => Math.round(v * 10) / 10;
const round4 = (v: number) => Math.round(v * 10000) / 10000;
