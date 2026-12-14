import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentVendor } from "@/lib/auth";
import { config } from "@/lib/config";
import { baseUrl } from "@/lib/url";
import { BUNDLES, startCheckout, vendorPayments } from "@/lib/payments";
import { formatNaira } from "@/lib/util";

async function buy(form: FormData) {
  "use server";
  const vendor = await currentVendor();
  if (!vendor) redirect("/login");
  const url = await startCheckout(vendor, Number(form.get("credits")), await baseUrl());
  revalidatePath("/dashboard", "layout");
  redirect(url);
}

export default async function CreditsPage({ searchParams }: PageProps<"/dashboard/credits">) {
  const vendor = (await currentVendor())!;
  const { paid, failed } = await searchParams;
  const payments = await vendorPayments(vendor.id);

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="cond text-[46px] sm:text-[56px]">Listing credits</h1>
      <p className="mt-3 max-w-[56ch] text-[15.5px] text-ink-2">
        One credit is one live 3D listing: the model, a free remake, our check, hosting and the share link.
      </p>

      <div className="mt-6 grid gap-2.5">
        {paid && <p className="rounded-[var(--r)] bg-ok-soft px-4 py-3 text-ok">Payment received. Your credits are added.</p>}
        {failed && <p className="rounded-[var(--r)] bg-bad-soft px-4 py-3 text-bad">The payment didn’t go through. No money was taken.</p>}
        {config.paymentsProvider === "dev" && (
          <p className="rounded-[var(--r)] bg-warn-soft px-4 py-3 text-[14.5px] text-warn">Test mode: buying adds credits straight away, with no payment.</p>
        )}
      </div>

      <div className="mt-2 flex items-baseline gap-3 border-b border-line pb-5">
        <p className="figure text-[84px] text-brass">{vendor.credit_balance}</p>
        <p className="text-[17px] text-ink-2">{vendor.credit_balance === 1 ? "credit left" : "credits left"}</p>
      </div>

      <h2 className="mt-8 text-[19px] font-semibold">Buy more</h2>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
        {BUNDLES.map((b, i) => (
          <form key={b.credits} action={buy} className={`panel flex flex-col p-5 ${i === 1 ? "border-brass/50" : ""}`}>
            <input type="hidden" name="credits" value={b.credits} />
            <p className="text-[16px] font-semibold">
              {b.credits} {b.credits > 1 ? "listings" : "listing"}
            </p>
            <p className="figure mt-3 text-[44px]">{formatNaira(b.priceNgn)}</p>
            <p className="mt-1 text-[14px] text-ink-3">{formatNaira(Math.round(b.priceNgn / b.credits))} each</p>
            <button className={`${i === 1 ? "btn-brass" : "btn-out"} mt-5`}>Buy</button>
          </form>
        ))}
      </div>
      <p className="mt-3 text-[14px] text-ink-3">Pay by card, bank transfer or USSD through Flutterwave.</p>

      {payments.length > 0 && (
        <section className="mt-10">
          <h2 className="text-[19px] font-semibold">Payment history</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-[14.5px]">
              <thead className="text-left text-[13px] text-ink-3">
                <tr>
                  <th className="pb-2 font-medium">Date</th>
                  <th className="pb-2 font-medium">Credits</th>
                  <th className="pb-2 font-medium">Amount</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Reference</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.reference} className="border-t border-line">
                    <td className="py-2.5">{p.created_at.slice(0, 10)}</td>
                    <td className="py-2.5">{p.credits}</td>
                    <td className="py-2.5">{formatNaira(p.amount_ngn)}</td>
                    <td className="py-2.5 capitalize">{p.status}</td>
                    <td className="py-2.5 font-mono text-[12.5px] text-ink-3">{p.reference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
