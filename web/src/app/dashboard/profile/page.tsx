import { redirect } from "next/navigation";
import { currentVendor, normalisePhone } from "@/lib/auth";
import { storage } from "@/lib/storage";
import { ensureSlug, storeLogo, updateShop } from "@/lib/shop";
import { ShopAvatar } from "@/components/ShopAvatar";
import { logout } from "../../login/actions";

async function saveProfile(form: FormData) {
  "use server";
  const vendor = await currentVendor();
  if (!vendor) redirect("/login");

  const name = String(form.get("business_name") ?? "").trim();
  const whatsapp = normalisePhone(String(form.get("whatsapp") ?? ""));
  if (!name || !whatsapp) redirect("/dashboard/profile?error=1");

  const logoPath = (await storeLogo(vendor.id, form.get("logo"))) ?? vendor.logo_path;
  await updateShop(vendor.id, {
    business_name: name,
    slug: await ensureSlug(vendor, name),
    whatsapp,
    city: String(form.get("city") ?? "").trim() || null,
    instagram: String(form.get("instagram") ?? "").trim().replace(/^@/, "") || null,
    website: String(form.get("website") ?? "").trim() || null,
    email: String(form.get("email") ?? "").trim() || null,
    logo_path: logoPath,
  });
  redirect("/dashboard?saved=profile");
}

export default async function ProfilePage({ searchParams }: PageProps<"/dashboard/profile">) {
  const vendor = (await currentVendor())!;
  const { error } = await searchParams;
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="cond text-[46px] sm:text-[56px]">Shop profile</h1>
      <p className="mt-3 text-[15.5px] text-ink-2">Buyers see this on your product pages and your shop page.</p>
      <form action={saveProfile} className="mt-7 grid gap-5">
        <div className="flex items-center gap-4">
          <ShopAvatar name={vendor.business_name ?? "My shop"} logo={storage.publicUrl(vendor.logo_path)} size={64} />
          <div className="min-w-0">
            <label className="field-label mb-1" htmlFor="logo">
              Logo <span className="font-normal text-ink-3">(optional)</span>
            </label>
            <input
              id="logo"
              name="logo"
              type="file"
              accept="image/*"
              className="block w-full text-[14px] text-ink-2 file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-[var(--r)] file:border file:border-line-strong file:bg-transparent file:px-3 file:text-[14px] file:font-semibold file:text-ink"
            />
          </div>
        </div>
        <Field label="Shop name" name="business_name" defaultValue={vendor.business_name} required />
        <Field label="WhatsApp number" name="whatsapp" type="tel" defaultValue={vendor.whatsapp} required hint="Buyers tap “Chat with the seller” to message this number." />
        <Field label="City or area" name="city" defaultValue={vendor.city} placeholder="Ikeja, Lagos" />
        <Field label="Instagram" optional name="instagram" defaultValue={vendor.instagram} placeholder="@yourshop" />
        <Field label="Website" optional name="website" type="url" defaultValue={vendor.website} />
        <Field label="Email for receipts" optional name="email" type="email" defaultValue={vendor.email} />
        {error && (
          <p className="rounded-[var(--r)] bg-bad-soft px-4 py-3 text-[14.5px] text-bad" role="alert">
            Add your shop name and a valid WhatsApp number.
          </p>
        )}
        <button className="btn-brass w-full">Save</button>
      </form>
      <form action={logout} className="mt-10 border-t border-line pt-6">
        <button className="btn-out w-full">Log out</button>
      </form>
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
  hint,
  optional,
  ...rest
}: { label: string; name: string; defaultValue?: string | null; hint?: string; optional?: boolean } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "defaultValue"
>) {
  return (
    <div>
      <label className="field-label" htmlFor={name}>
        {label}
        {optional && <span className="font-normal text-ink-3"> (optional)</span>}
      </label>
      <input id={name} name={name} defaultValue={defaultValue ?? ""} className="field" {...rest} />
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}
