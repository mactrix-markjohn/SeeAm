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
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Listing credits</h1>
        <p className="hint mt-1">
          One credit = one live 3D listing: generation, a free retry, review, hosting and the share link.
        </p>
      </div>

      {paid && <p className="rounded-xl bg-brand-soft p-3 text-brand">Payment received. Your credits have been added.</p>}
      {failed && <p className="rounded-xl bg-[#fbeceb] p-3 text-danger">The payment didn’t go through. You haven’t been charged credits.</p>}
      {config.paymentsProvider === "dev" && (
        <p className="rounded-xl bg-warn-soft p-3 text-sm">Development mode: buying adds credits instantly with no payment.</p>
      )}

      <div className="card p-5">
        <p className="hint">Balance</p>
        <p className="text-3xl font-bold">{vendor.credit_balance} credit{vendor.credit_balance === 1 ? "" : "s"}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {BUNDLES.map((b) => (
          <form key={b.credits} action={buy} className="card flex flex-col gap-3 p-5">
            <input type="hidden" name="credits" value={b.credits} />
            <p className="text-lg font-semibold">{b.credits} listing{b.credits > 1 ? "s" : ""}</p>
            <p className="text-2xl font-bold">{formatNaira(b.priceNgn)}</p>
            <p className="hint">{formatNaira(Math.round(b.priceNgn / b.credits))} each</p>
            <button className="btn-primary mt-auto">Buy</button>
          </form>
        ))}
      </div>
      <p className="hint">Pay by card, bank transfer or USSD through Flutterwave.</p>

      {payments.length > 0 && (
        <div className="card overflow-x-auto p-5">
          <h2 className="mb-3 font-semibold">Payment history</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-muted">
              <tr><th className="pb-2 font-medium">Date</th><th className="pb-2 font-medium">Credits</th><th className="pb-2 font-medium">Amount</th><th className="pb-2 font-medium">Status</th><th className="pb-2 font-medium">Reference</th></tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.reference} className="border-t border-line">
                  <td className="py-2">{p.created_at.slice(0, 10)}</td>
                  <td className="py-2">{p.credits}</td>
                  <td className="py-2">{formatNaira(p.amount_ngn)}</td>
                  <td className="py-2 capitalize">{p.status}</td>
                  <td className="py-2 font-mono text-xs">{p.reference}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
