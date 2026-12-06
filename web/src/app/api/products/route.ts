import { z } from "zod";
import { handle, requireVendor } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";
import { col, list, newId, nowIso, type Product } from "@/lib/db";
import { slugify } from "@/lib/util";

const dim = z.coerce.number().positive().max(1000);

const ProductInput = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.enum(CATEGORIES.map((c) => c.id) as [string, ...string[]]),
  price_ngn: z.coerce.number().int().nonnegative().max(1_000_000_000).nullable().optional(),
  description: z.string().trim().max(600).optional().default(""),
  variant: z.string().trim().max(60).optional().default(""),
  height_cm: dim,
  width_cm: dim,
  depth_cm: dim,
});

export const POST = handle(async (req: Request) => {
  const vendor = await requireVendor();
  const input = ProductInput.parse(await req.json());

  const base = slugify(input.variant ? `${input.name} ${input.variant}` : input.name);
  const taken = new Set(
    (await list<Product>(col.products().where("vendor_id", "==", vendor.id))).map((p) => p.slug),
  );
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;

  const id = newId();
  const row: Omit<Product, "id"> = {
    vendor_id: vendor.id,
    name: input.name,
    slug,
    category: input.category,
    price_ngn: input.price_ngn ?? null,
    description: input.description || null,
    variant: input.variant || null,
    height_cm: input.height_cm,
    width_cm: input.width_cm,
    depth_cm: input.depth_cm,
    status: "draft",
    vendor_approved: 0,
    admin_approved: 0,
    reject_reason: null,
    current_job_id: null,
    regenerations_used: 0,
    credit_state: "none",
    turn_deg: 0,
    created_at: nowIso(),
    updated_at: nowIso(),
  };
  await col.products().doc(id).set(row);
  return Response.json({ id, slug });
});
