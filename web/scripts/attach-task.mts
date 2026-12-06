/**
 * Dev/test tool: attach an already-finished Tripo task to a product, so the
 * pipeline downloads (free), optimises and sends it to review.
 *   npx tsx --env-file=.env.local scripts/attach-task.mts <productId> <tripoTaskId>
 */
import { addCredits } from "../src/lib/credits";
import { col, getById, newId, nowIso, type Product } from "../src/lib/db";

const [productId, taskId] = process.argv.slice(2);
const product = await getById<Product>(col.products(), productId);
if (!product) throw new Error("No such product");
const jobId = newId();
await col.jobs().doc(jobId).set({
  product_id: product.id, vendor_id: product.vendor_id, status: "generating", provider: "tripo",
  provider_task_id: taskId, provider_model: "existing-task", progress: 0, attempts: 1,
  raw_glb_path: null, preview_path: null, optimised_glb_path: null, usdz_path: null, poster_path: null,
  poster_rendered: 0, file_size: null, face_count: null, credit_cost: null, scale_report: null, flags: null,
  error: null, next_poll_at: 0, lease_until: null, created_at: nowIso(), updated_at: nowIso(),
});
if (product.credit_state === "none") await addCredits(product.vendor_id, -1, "listing", product.id);
await col.products().doc(product.id).update({ status: "processing", current_job_id: jobId, credit_state: "reserved", updated_at: nowIso() });
console.log(JSON.stringify({ jobId }));
process.exit(0);
