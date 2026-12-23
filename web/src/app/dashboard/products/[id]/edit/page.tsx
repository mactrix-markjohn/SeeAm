import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentVendor } from "@/lib/auth";
import { CATEGORIES, sizeSide } from "@/lib/categories";
import { col, getById, nowIso, type ModelJob, type Product } from "@/lib/db";
import { reoptimise, setProduct } from "@/lib/pipeline";

const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

async function loadOwn(id: string) {
  const vendor = await currentVendor();
  if (!vendor) redirect("/login");
  const product = await getById<Product>(col.products(), id);
  if (!product || (product.vendor_id !== vendor.id && !vendor.is_admin))
    notFound();
  return product;
}

async function save(form: FormData) {
  "use server";
  const id = String(form.get("id"));
  const product = await loadOwn(id);
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 80)
    redirect(`/dashboard/products/${id}/edit?error=name`);
  const priceRaw = String(form.get("price") ?? "").replace(/[^\d]/g, "");
  const fields: Partial<Product> = {
    name,
    price_ngn: priceRaw ? Math.min(Number(priceRaw), 1_000_000_000) : null,
    variant:
      String(form.get("variant") ?? "")
        .trim()
        .slice(0, 60) || null,
    description:
      String(form.get("description") ?? "")
        .trim()
        .slice(0, 600) || null,
    updated_at: nowIso(),
  };
  const dims = (["width_cm", "depth_cm", "height_cm"] as const).map((k) =>
    Number(form.get(k)),
  );
  if (dims.some((d) => !(d > 0 && d <= 1000)))
    redirect(`/dashboard/products/${id}/edit?error=size`);
  [fields.width_cm, fields.depth_cm, fields.height_cm] = dims;
  const sizeChanged =
    dims[0] !== product.width_cm ||
    dims[1] !== product.depth_cm ||
    dims[2] !== product.height_cm;
  // Category only changes before a model exists.
  if (!product.current_job_id) {
    const cat = String(form.get("category"));
    if (CATEGORIES.some((c) => c.id === cat)) fields.category = cat;
  }
  // The link (slug) stays the same, so links already shared keep working.
  await col.products().doc(id).update(fields);
  // A new size re-scales the existing model for free; no new 3D job.
  const job = product.current_job_id
    ? await getById<ModelJob>(col.jobs(), product.current_job_id)
    : null;
  if (sizeChanged && job?.raw_glb_path && job.status === "done") {
    await reoptimise(job.id);
    // Re-scaling sends a listing back to review; a published one stays published.
    if (product.status === "live" || product.status === "hidden")
      await setProduct(id, { status: product.status });
  }
  revalidatePath(`/dashboard/products/${id}`);
  redirect(`/dashboard/products/${id}?saved=1`);
}

const ERRORS: Record<string, string> = {
  name: "Give the product a name of at least 2 letters.",
  size: "Enter the width, depth and height in cm.",
};

export default async function EditListingPage({
  params,
  searchParams,
}: PageProps<"/dashboard/products/[id]/edit">) {
  const { id } = await params;
  const product = await loadOwn(id);
  const err = (await searchParams).error;
  const error = typeof err === "string" ? ERRORS[err] : undefined;
  const hasModel = !!product.current_job_id;
  const side = sizeSide(product.category, {
    width: product.width_cm,
    height: product.height_cm,
    depth: product.depth_cm,
  });

  return (
    <div className="mx-auto max-w-lg">
      <Link
        href={`/dashboard/products/${id}`}
        className="btn-quiet -ml-3 min-h-10"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="m15 6-6 6 6 6" />
        </svg>
        Back to the listing
      </Link>
      <h1 className="cond mt-2 text-[46px] sm:text-[56px]">Edit details</h1>
      <p className="mt-3 text-[15.5px] text-ink-2">
        Changes show on the product page straight away. The link stays the same.
      </p>

      {error && (
        <p
          className="mt-6 rounded-[var(--r)] bg-bad-soft px-4 py-3 text-[14.5px] text-bad"
          role="alert"
        >
          {error}
        </p>
      )}

      <form action={save} className="mt-7 grid gap-5">
        <input type="hidden" name="id" value={id} />
        <div>
          <label className="field-label" htmlFor="name">
            Product name
          </label>
          <input
            id="name"
            name="name"
            className="field"
            defaultValue={product.name}
            required
            minLength={2}
            maxLength={80}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="price">
            Price in naira{" "}
            <span className="font-normal text-ink-3">(optional)</span>
          </label>
          <input
            id="price"
            name="price"
            inputMode="numeric"
            className="field"
            defaultValue={
              product.price_ngn != null
                ? product.price_ngn.toLocaleString("en-NG")
                : ""
            }
            placeholder="85,000"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="variant">
            Colour or finish{" "}
            <span className="font-normal text-ink-3">(optional)</span>
          </label>
          <input
            id="variant"
            name="variant"
            className="field"
            defaultValue={product.variant ?? ""}
            maxLength={60}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="description">
            Short description{" "}
            <span className="font-normal text-ink-3">(optional)</span>
          </label>
          <textarea
            id="description"
            name="description"
            className="field min-h-28 py-3.5"
            defaultValue={product.description ?? ""}
            maxLength={600}
          />
        </div>

        <fieldset className="border-t border-line pt-5">
          <legend className="sr-only">Size</legend>
          <p className="field-label">Size</p>
          <p className="field-hint mb-3">
            Measure the full product with a tape, including handles, lids and
            legs. The {side} sets the size of the 3D model and the other sides
            follow in proportion.
            {hasModel && " Saving a new size resizes the 3D model for free."}
          </p>
          <>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  ["width_cm", "Width", product.width_cm],
                  ["depth_cm", "Depth", product.depth_cm],
                  ["height_cm", "Height", product.height_cm],
                ] as const
              ).map(([k, label, v]) => (
                <div key={k}>
                  <label
                    className="mb-1 block text-[14px] text-ink-2"
                    htmlFor={k}
                  >
                    {label}, cm
                  </label>
                  <input
                    id={k}
                    name={k}
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0.5"
                    max="1000"
                    required
                    className="field"
                    defaultValue={v}
                  />
                </div>
              ))}
            </div>
            {!hasModel && (
              <>
                <label className="field-label mt-5" htmlFor="category">
                  What is it?
                </label>
                <select
                  id="category"
                  name="category"
                  className="field"
                  defaultValue={product.category}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </>
            )}
          </>
        </fieldset>

        <button className="btn-brass mt-2 w-full">Save changes</button>
      </form>
    </div>
  );
}
