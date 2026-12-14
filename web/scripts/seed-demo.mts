/**
 * Local design data: fills the Firebase emulators with a demo shop and listings
 * in every state (live, in review, processing, draft), built from real 3D models.
 *   npx tsx --env-file=.env.local scripts/seed-demo.mts <coffee-table.gltf> <agbada-raw.glb> <photos-dir>
 * Refuses to run unless FIRESTORE_EMULATOR_HOST is set.
 */
import fs from "node:fs";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { col, newId, nowIso, type ModelJob, type Product, type Vendor } from "../src/lib/db";
import { makePosters, optimiseModel } from "../src/lib/optimize";
import { storage } from "../src/lib/storage";

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error("Refusing to seed: FIRESTORE_EMULATOR_HOST is not set (this would write to production).");
  process.exit(2);
}

const [tableGltf, agbadaGlb, photosDir] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const tableRaw = await io.writeBinary(await io.read(tableGltf));
const agbadaRaw = new Uint8Array(fs.readFileSync(agbadaGlb));
const tablePoster = fs.readFileSync(path.resolve("../design/concepts/assets/table.png"));

const vendorId = newId();
const vendor: Omit<Vendor, "id"> = {
  phone: "+2340000000000",
  whatsapp: "+2348031234567",
  email: null,
  business_name: "Demo Furniture Store",
  slug: "demo-store",
  logo_path: null,
  city: "Lekki, Lagos",
  instagram: "demofurniture",
  website: null,
  credit_balance: 8,
  is_admin: 1,
  created_at: nowIso(),
};
await col.vendors().doc(vendorId).set(vendor);

type Seed = {
  name: string;
  category: string;
  price: number | null;
  description: string | null;
  dims: [number, number, number]; // H, W, D
  status: Product["status"];
  raw?: Uint8Array;
  poster?: Buffer;
  vendorApproved?: number;
  progress?: number;
  views?: number[];
};

const seeds: Seed[] = [
  {
    name: "Modern coffee table",
    category: "table",
    price: 120000,
    description: "Cast-stone top with inlaid oak, on solid oak sled legs. Seats comfortably in front of a three-seater.",
    dims: [39, 120.2, 60],
    status: "live",
    raw: tableRaw,
    poster: tablePoster,
    views: [62, 18, 11, 7],
  },
  {
    name: "Agbada display figure",
    category: "other",
    price: 85000,
    description: "Life-size display figure wearing our teal agbada.",
    dims: [170, 92, 45],
    status: "live",
    raw: agbadaRaw,
    views: [31, 9, 4, 3],
  },
  {
    name: "Oak bench",
    category: "table",
    price: 95000,
    description: null,
    dims: [45, 120, 35],
    status: "needs_review",
    raw: tableRaw,
    poster: tablePoster,
    vendorApproved: 0,
  },
  { name: "Velvet armchair", category: "chair", price: 210000, description: null, dims: [86, 78, 80], status: "processing", progress: 45 },
  { name: "Leather ottoman", category: "chair", price: 60000, description: null, dims: [42, 60, 60], status: "draft" },
];

const day = (n: number) => new Date(Date.now() - n * 86400_000).toISOString().slice(0, 10);

for (const [i, s] of seeds.entries()) {
  const productId = newId();
  const jobId = s.status === "draft" ? null : newId();
  const [h, w, d] = s.dims;
  const slug = s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const created = new Date(Date.now() - (seeds.length - i) * 3600_000).toISOString();

  const product: Omit<Product, "id"> = {
    vendor_id: vendorId,
    name: s.name,
    slug,
    category: s.category,
    price_ngn: s.price,
    description: s.description,
    variant: null,
    height_cm: h,
    width_cm: w,
    depth_cm: d,
    status: s.status,
    vendor_approved: s.status === "live" ? 1 : (s.vendorApproved ?? 0),
    admin_approved: s.status === "live" ? 1 : 0,
    reject_reason: null,
    current_job_id: jobId,
    regenerations_used: 0,
    credit_state: s.status === "live" ? "used" : s.status === "draft" ? "none" : "reserved",
    turn_deg: 0,
    created_at: created,
    updated_at: created,
  };
  await col.products().doc(productId).set(product);

  // Photos for every listing (the studio table views stand in).
  for (const angle of ["front", "left", "back", "right"] as const) {
    const file = path.join(photosDir, `${angle}.jpg`);
    if (!fs.existsSync(file)) continue;
    const key = await storage.put(`photos/${vendorId}/${productId}/${angle}.jpg`, fs.readFileSync(file));
    await col.photos().doc(`${productId}_${angle}`).set({
      product_id: productId, angle, storage_path: key, width: 1024, height: 1024,
      quality_score: 1, quality_notes: null, cutout_path: null, cutout_coverage: null, created_at: created,
    });
  }

  if (!jobId) continue;
  const job: Omit<ModelJob, "id"> = {
    product_id: productId, vendor_id: vendorId, kind: "listing", variant_key: "rodin", variant_label: "Hyper3D Rodin Gen-2.5",
    settings: null, status: s.raw ? "done" : "generating", provider: "fal", provider_task_id: null, provider_model: "seed",
    progress: s.raw ? 100 : (s.progress ?? 0), attempts: 1, raw_glb_path: null, preview_path: null, optimised_glb_path: null,
    usdz_path: null, poster_path: null, poster_rendered: 0, file_size: null, face_count: null, credit_cost: null, cost_usd: 0.4,
    scale_report: null, flags: null, error: null, next_poll_at: Date.now() + 365 * 86400_000, lease_until: null,
    created_at: created, updated_at: created,
  };
  if (s.raw) {
    const r = await optimiseModel(s.raw, { heightCm: h, widthCm: w, depthCm: d });
    const base = `models/${vendorId}/${productId}/${jobId}`;
    job.optimised_glb_path = await storage.put(`${base}/model-seed.glb`, r.glb);
    if (s.poster) {
      const { poster, og } = await makePosters(s.poster);
      job.poster_path = await storage.put(`${base}/poster-seed.webp`, poster);
      await storage.put(`${base}/og-seed.jpg`, og);
    }
    job.file_size = r.bytes;
    job.face_count = r.faces;
    job.scale_report = JSON.stringify(r.report);
    job.flags = JSON.stringify(r.flags);
  }
  await col.jobs().doc(jobId).set(job);

  for (const [k, n] of (s.views ?? []).entries()) {
    if (!n) continue;
    for (let back = 0; back < 5; back++) {
      const doc = `${productId}_${day(back)}`;
      const per = Math.max(1, Math.round(n / 5));
      const type = ["view", "interact", "ar_launch", "whatsapp_tap"][k];
      await col.stats().doc(doc).set({ product_id: productId, day: day(back), [type]: per }, { merge: true });
    }
  }
  console.log(`seeded ${s.status.padEnd(12)} ${s.name}`);
}
console.log("done. Log in with the demo login.");
process.exit(0);
