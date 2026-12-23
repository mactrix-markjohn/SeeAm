import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentVendor, normalisePhone } from "@/lib/auth";
import { ensureSlug, storeLogo, updateShop } from "@/lib/shop";
import { storage } from "@/lib/storage";
import { Logo } from "@/components/Logo";
import { ShopAvatar } from "@/components/ShopAvatar";
import { CATEGORIES } from "@/lib/categories";
import { SHOWCASE } from "@/lib/showcase";

export const metadata: Metadata = { title: "Set up your shop" };

const STEPS = ["shop", "logo", "start"] as const;
type Step = (typeof STEPS)[number];

async function saveShop(form: FormData) {
  "use server";
  const vendor = await currentVendor();
  if (!vendor) redirect("/login");
  const name = String(form.get("business_name") ?? "").trim();
  const whatsapp = normalisePhone(String(form.get("whatsapp") ?? ""));
  if (name.length < 2) redirect("/welcome?error=name");
  if (!whatsapp) redirect("/welcome?error=whatsapp");
  await updateShop(vendor.id, {
    business_name: name,
    slug: await ensureSlug(vendor, name),
    whatsapp,
    city: String(form.get("city") ?? "").trim() || null,
  });
  redirect("/welcome?step=logo");
}

async function saveLogo(form: FormData) {
  "use server";
  const vendor = await currentVendor();
  if (!vendor) redirect("/login");
  try {
    const logo = await storeLogo(vendor.id, form.get("logo"));
    if (logo) await updateShop(vendor.id, { logo_path: logo });
  } catch {
    redirect("/welcome?step=logo&error=logo");
  }
  redirect("/welcome?step=start");
}

const ERRORS: Record<string, string> = {
  name: "Enter your shop name.",
  whatsapp: "Enter a WhatsApp number buyers can message, for example 0803 123 4567.",
  logo: "We couldn’t use that picture. Try a JPG or PNG, or skip this step.",
};

export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const vendor = await currentVendor();
  if (!vendor) redirect("/login");
  const sp = await searchParams;
  const step: Step = STEPS.includes(sp.step as Step) ? (sp.step as Step) : "shop";
  // Later steps need a shop name first.
  if (step !== "shop" && !vendor.business_name) redirect("/welcome");
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;
  const index = STEPS.indexOf(step);
  const name = vendor.business_name ?? "";

  return (
    <div className="relative min-h-full overflow-clip">
      <div className="spot -top-48 h-[560px] w-[760px]" aria-hidden="true" />
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2 sm:px-6">
        <Logo size={24} href="/welcome" />
        <p className="text-[14px] text-ink-2">Step {index + 1} of 3</p>
      </header>

      <main className="relative mx-auto w-full max-w-[460px] px-5 pt-6 pb-14 sm:pt-12">
        <ol className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {STEPS.map((s, i) => (
            <li key={s} className={`h-[3px] rounded-full ${i <= index ? "bg-brass-fill" : "bg-line"}`} />
          ))}
        </ol>

        {error && (
          <p className="mt-6 rounded-[var(--r)] bg-bad-soft px-4 py-3 text-[14.5px] text-bad" role="alert">
            {error}
          </p>
        )}

        {step === "shop" && (
          <>
            <h1 className="cond mt-8 text-[52px]">Set up your shop</h1>
            <p className="mt-3 text-[16px] text-ink-2">Buyers see this on every product link you share.</p>
            <form action={saveShop} className="mt-8 grid gap-5">
              <div>
                <label className="field-label" htmlFor="business_name">
                  Shop name
                </label>
                <input
                  id="business_name"
                  name="business_name"
                  className="field"
                  defaultValue={name}
                  required
                  minLength={2}
                  maxLength={60}
                  placeholder="Ada Furniture"
                  autoComplete="organization"
                  aria-invalid={sp.error === "name" ? true : undefined}
                  autoFocus
                />
              </div>
              <div>
                <label className="field-label" htmlFor="whatsapp">
                  WhatsApp number
                </label>
                <input
                  id="whatsapp"
                  name="whatsapp"
                  type="tel"
                  inputMode="tel"
                  className="field"
                  defaultValue={vendor.whatsapp ?? vendor.phone}
                  required
                  placeholder="0803 123 4567"
                  aria-invalid={sp.error === "whatsapp" ? true : undefined}
                />
                <p className="field-hint">Buyers tap “Chat with the seller” to message this number.</p>
              </div>
              <div>
                <label className="field-label" htmlFor="city">
                  City or area <span className="font-normal text-ink-3">(optional)</span>
                </label>
                <input id="city" name="city" className="field" defaultValue={vendor.city ?? ""} placeholder="Ikeja, Lagos" autoComplete="address-level2" />
              </div>
              <button className="btn-brass mt-2 w-full">Continue</button>
            </form>
          </>
        )}

        {step === "logo" && (
          <>
            <h1 className="cond mt-8 text-[52px]">Add your logo</h1>
            <p className="mt-3 text-[16px] text-ink-2">It sits next to your shop name. You can change it any time in Shop profile.</p>
            <form action={saveLogo} className="mt-8 grid gap-5">
              <div className="flex items-center gap-4">
                <ShopAvatar name={name} logo={storage.publicUrl(vendor.logo_path)} size={72} />
                <div className="min-w-0">
                  <label className="field-label mb-1" htmlFor="logo">
                    Logo picture
                  </label>
                  <input
                    id="logo"
                    name="logo"
                    type="file"
                    accept="image/*"
                    className="block w-full text-[14px] text-ink-2 file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-[var(--r)] file:border file:border-line-strong file:bg-transparent file:px-3 file:text-[14px] file:font-semibold file:text-ink"
                  />
                  <p className="field-hint">A square picture works best.</p>
                </div>
              </div>
              <button className="btn-brass mt-2 w-full">Save and continue</button>
              <Link href="/welcome?step=start" className="btn-quiet justify-self-center">
                Skip for now
              </Link>
            </form>
          </>
        )}

        {step === "start" && (
          <>
            <h1 className="cond mt-8 text-[52px]">Make your first 3D listing</h1>
            <p className="mt-3 text-[16px] text-ink-2">Pick something you sell often. Here’s what you need:</p>
            <div className="stage-floor relative mt-6 h-[200px] overflow-clip rounded-[var(--r-panel)] border border-line">
              <div className="rule absolute top-[9%] right-[12%] left-[12%]" aria-hidden="true">
                <span>Real size</span>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/home/table.webp" alt="" className="absolute top-[24%] left-1/2 w-[300px] -translate-x-1/2 brightness-[.94]" />
            </div>
            <ol className="mt-5 border-t border-line">
              {[
                ["2 to 4 photos", "The front, plus the sides and back if you can, on a plain background."],
                ["A tape measure", "For the width, depth and height in cm or inches."],
                vendor.trial
                  ? ["1 free try", `You have ${vendor.credit_balance}. Each 3D model uses one, remakes too.`]
                  : ["1 credit", `You have ${vendor.credit_balance}. You check the model before buyers see it.`],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-4 border-b border-line py-3.5">
                  <span className="figure w-4 shrink-0 text-[26px] text-brass">{i + 1}</span>
                  <span>
                    <span className="block font-semibold">{t}</span>
                    <span className="block text-[14.5px] text-ink-2">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
            <h2 className="mt-8 text-[17px] font-semibold">What do you sell most?</h2>
            <p className="mt-1 text-[14.5px] text-ink-2">We’ll open your first listing with the right photo examples.</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {CATEGORIES.filter((c) => c.id !== "other").map((c) => {
                const ex = SHOWCASE.find((x) => x.id === c.example);
                return (
                  <Link
                    key={c.id}
                    href={`/dashboard/products/new?type=${c.id}`}
                    className="flex min-h-11 items-center gap-2 rounded-full border border-line-strong py-1 pr-4 pl-1.5 text-[14px] font-medium text-ink no-underline hover:border-brass"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {ex && <img src={ex.thumb} alt="" className="h-8 w-8 rounded-full bg-raised object-contain p-0.5" />}
                    {c.label}
                  </Link>
                );
              })}
            </div>
            <div className="mt-6 grid gap-2.5">
              <Link href="/dashboard" className="btn-out w-full">
                Go to my dashboard first
              </Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
