import Link from "next/link";
import { currentVendor } from "@/lib/auth";
import { Logo } from "@/components/Logo";

export default async function Home() {
  const vendor = await currentVendor();
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-6">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href={vendor ? "/dashboard" : "/login"} className="btn-secondary">
          {vendor ? "Dashboard" : "Log in"}
        </Link>
      </header>

      <section className="grid flex-1 items-center gap-10 py-14 md:grid-cols-2">
        <div>
          <p className="mb-3 inline-block rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand">
            For Nigerian sellers
          </p>
          <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
            Let customers see your product in their room before they buy.
          </h1>
          <p className="mt-4 text-lg text-muted">
            Snap 2–4 photos and enter the real size. SeeAm makes a true-to-size 3D model and a link
            you can share on WhatsApp. Customers tap it and place the product in their space.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={vendor ? "/dashboard/products/new" : "/login"} className="btn-primary">
              Create a 3D listing
            </Link>
            <span className="self-center text-sm text-muted">₦1,500 per listing. No subscription.</span>
          </div>
        </div>
        <ol className="card divide-y divide-line">
          {[
            ["Take photos", "Front plus up to three more sides, on a plain background."],
            ["Enter the size", "Height, width and depth in cm, so it shows at real size."],
            ["Approve the model", "Spin it in 3D and try it in your own shop first."],
            ["Share the link", "Paste it into WhatsApp, Instagram or your website."],
          ].map(([title, body], i) => (
            <li key={title} className="flex gap-4 p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-brand-ink">
                {i + 1}
              </span>
              <div>
                <p className="font-semibold">{title}</p>
                <p className="hint">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <footer className="py-6 text-sm text-muted">SeeAm: Pidgin for “see it”.</footer>
    </main>
  );
}
