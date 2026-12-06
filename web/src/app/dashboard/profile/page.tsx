import { redirect } from "next/navigation";
import sharp from "sharp";
import { currentVendor, normalisePhone } from "@/lib/auth";
import { col } from "@/lib/db";
import { vendorBySlug } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { slugify } from "@/lib/util";

async function saveProfile(form: FormData) {
  "use server";
  const vendor = await currentVendor();
  if (!vendor) redirect("/login");

  const name = String(form.get("business_name") ?? "").trim();
  const whatsapp = normalisePhone(String(form.get("whatsapp") ?? ""));
  if (!name || !whatsapp) redirect("/dashboard/profile?error=1");

  // Keep the slug stable once set, so shared links don't break.
  let slug = vendor.slug;
  if (!slug) {
    const base = slugify(name);
    slug = base;
    for (let i = 2; (await vendorBySlug(slug)) !== null; i++) {
      slug = `${base}-${i}`;
    }
  }

  let logoPath = vendor.logo_path;
  const logo = form.get("logo");
  if (logo instanceof File && logo.size > 0) {
    const buf = await sharp(Buffer.from(await logo.arrayBuffer()))
      .resize(256, 256, { fit: "cover" })
      .webp({ quality: 85 })
      .toBuffer();
    logoPath = await storage.put(`logos/${vendor.id}-${Date.now()}.webp`, buf);
  }

  await col.vendors().doc(vendor.id).update({
    business_name: name,
    slug,
    whatsapp,
    city: String(form.get("city") ?? "").trim() || null,
    instagram: String(form.get("instagram") ?? "").trim().replace(/^@/, "") || null,
    website: String(form.get("website") ?? "").trim() || null,
    email: String(form.get("email") ?? "").trim() || null,
    logo_path: logoPath,
  });
  redirect("/dashboard");
}

export default async function ProfilePage({ searchParams }: PageProps<"/dashboard/profile">) {
  const vendor = (await currentVendor())!;
  const { error } = await searchParams;
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-bold">Business profile</h1>
      <p className="hint mt-1">This shows on your product pages.</p>
      <form action={saveProfile} className="card mt-6 space-y-4 p-5">
        <Field label="Business name" name="business_name" defaultValue={vendor.business_name} required />
        <Field label="WhatsApp number" name="whatsapp" type="tel" defaultValue={vendor.whatsapp} required hint="Customers tap “Chat seller” to message this number." />
        <Field label="City / area" name="city" defaultValue={vendor.city} placeholder="Ikeja, Lagos" />
        <Field label="Instagram (optional)" name="instagram" defaultValue={vendor.instagram} placeholder="@yourshop" />
        <Field label="Website (optional)" name="website" type="url" defaultValue={vendor.website} />
        <Field label="Email (optional, for receipts)" name="email" type="email" defaultValue={vendor.email} />
        <div>
          <label className="label" htmlFor="logo">Logo (optional)</label>
          <input id="logo" name="logo" type="file" accept="image/*" className="block w-full text-sm" />
        </div>
        {error && <p className="text-sm text-danger">Business name and a valid WhatsApp number are required.</p>}
        <button className="btn-primary w-full">Save</button>
      </form>
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
  hint,
  ...rest
}: { label: string; name: string; defaultValue?: string | null; hint?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue">) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} defaultValue={defaultValue ?? ""} className="input" {...rest} />
      {hint && <p className="hint mt-1">{hint}</p>}
    </div>
  );
}
