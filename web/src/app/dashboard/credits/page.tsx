import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentVendor } from "@/lib/auth";
import { config } from "@/lib/config";
import { baseUrl } from "@/lib/url";
import { BUNDLES, canBuy, startCheckout, vendorPayments } from "@/lib/payments";
import { formatNaira } from "@/lib/util";

async function buy(form: FormData) {
  "use server";
  const vendor = await currentVendor();
  if (!vendor) redirect("/login");
  let url: string;
  try {
    url = await startCheckout(vendor, Number(form.get("credits")), await baseUrl());
  } catch (e) {
    console.error("[payments] checkout failed:", (e as Error).message);
    url = "/dashboard/credits?payment=error";
  }
  revalidatePath("/dashboard", "layout");
  redirect(url);
}

const NOTICES: Record<string, { tone: string; text: string }> = {
  paid: { tone: "bg-ok-soft text-ok", text: "Payment received. Your credits are added." },
  pending: {
    tone: "bg-warn-soft text-warn",
    text: "We’re waiting for your bank to confirm. Your credits appear here as soon as it does, so please don’t pay again.",
  },
  failed: { tone: "bg-bad-soft text-bad", text: "The payment didn’t go through, so no credits were added. If money left your account, message us with the reference below." },
  cancelled: { tone: "bg-warn-soft text-warn", text: "You left before paying. Nothing was bought." },
  error: { tone: "bg-bad-soft text-bad", text: "We couldn’t open the payment page. Try again in a minute." },
};

/** What free accounts see while credits aren't on sale. */
function FreeTries({ left }: { left: number }) {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="cond text-[46px] sm:text-[56px]">Free tries</h1>
      <section className="stage-floor mt-6 rounded-[var(--r-panel)] border border-line p-6 sm:p-8">
        <p className="flex items-baseline gap-3">
          <span className="figure text-[88px] text-brass">{left}</span>
          <span className="text-[17px] text-ink-2">
            of {config.freeTries} {config.freeTries === 1 ? "try" : "tries"} left
          </span>
        </p>
        <p className="mt-3 max-w-[52ch] text-[15.5px] text-ink-2">
          Each 3D model uses one try, and so does making a model again with new photos. If we can’t make a model, you get the try back. The links you share keep working.
        </p>
      </section>
      <h2 className="mt-8 text-[19px] font-semibold">Want more?</h2>
      <p className="mt-1 max-w-[52ch] text-[15.5px] text-ink-2">Post your product link in the WhatsApp group and tell us what you’d change.</p>
      <a href={config.whatsappGroupUrl} target="_blank" rel="noopener" className="btn-brass mt-4 w-full sm:w-auto">
        Open the WhatsApp group
      </a>
    </div>
  );
}

export default async function CreditsPage({ searchParams }: PageProps<"/dashboard/credits">) {
  const vendor = (await currentVendor())!;
  const { payment } = await searchParams;
  const notice = typeof payment === "string" ? NOTICES[payment] : undefined;
  if (!canBuy(vendor)) return <FreeTries left={vendor.credit_balance} />;
  const payments = await vendorPayments(vendor.id);

  const base = BUNDLES[0].priceNgn;
  const credits = vendor.credit_balance;

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="cond text-[46px] sm:text-[56px]">Listing credits</h1>
      <p className="mt-3 max-w-[60ch] text-[15.5px] text-ink-2">One credit makes one live 3D listing. Pay once per listing, with no monthly fee.</p>

      <div className="mt-6 grid gap-2.5">
        {notice && (
          <p className={`rounded-[var(--r)] px-4 py-3 ${notice.tone}`} role="status">
            {notice.text}
          </p>
        )}
        {config.paymentsProvider === "dev" && (
          <p className="rounded-[var(--r)] bg-warn-soft px-4 py-3 text-[14.5px] text-warn">Test mode: buying adds credits straight away, with no payment.</p>
        )}
      </div>

      <section className="stage-floor mt-4 grid gap-6 rounded-[var(--r-panel)] border border-line p-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:p-8">
        <p className="flex items-baseline gap-3">
          <span className="figure text-[88px] text-brass">{credits}</span>
          <span className="text-[17px] text-ink-2">{vendor.trial ? (credits === 1 ? "free try left" : "free tries left") : credits === 1 ? "credit left" : "credits left"}</span>
        </p>
        <div className="sm:border-l sm:border-line sm:pl-8">
          <p className="font-semibold">
            {credits === 0 ? "Buy a credit to make your next listing." : `Enough for ${credits} more ${credits === 1 ? "listing" : "listings"}.`}
          </p>
          <ul className="mt-2 grid gap-1.5 text-[14.5px] text-ink-2">
            {["The 3D model, scaled to your measurements", "A second version from the same photos if the first isn’t right", "Your credit back if a model can’t be made", "Hosting, the share link, the QR code and your shop page"].map(
              (t) => (
                <li key={t} className="flex gap-2">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="mt-[3px] shrink-0 text-brass" aria-hidden="true">
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                  {t}
                </li>
              ),
            )}
          </ul>
        </div>
      </section>

      <h2 className="mt-10 text-[19px] font-semibold">Buy credits</h2>
      <p className="mt-1 text-[14.5px] text-ink-2">Sell one ₦45,000 handbag and you’ve covered {Math.floor(45_000 / base)} listings.</p>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
        {BUNDLES.map((b, i) => {
          const each = Math.round(b.priceNgn / b.credits);
          const save = Math.round((1 - each / base) * 100);
          const rec = i === 1;
          return (
            <form key={b.credits} action={buy} className={`panel relative flex flex-col p-5 ${rec ? "border-brass/70" : ""}`}>
              <input type="hidden" name="credits" value={b.credits} />
              <div className="flex items-center justify-between gap-2">
                <p className="text-[16px] font-semibold">
                  {b.credits} {b.credits > 1 ? "listings" : "listing"}
                </p>
                {rec ? (
                  <span className="tag bg-brass-soft text-brass">Recommended</span>
                ) : save > 0 ? (
                  <span className="tag bg-ok-soft text-ok">Save {save}%</span>
                ) : null}
              </div>
              <p className="figure mt-4 text-[44px]">{formatNaira(b.priceNgn)}</p>
              <p className="mt-1 text-[14px] text-ink-2">
                {formatNaira(each)} per listing{rec && save > 0 ? <span className="ml-2 text-ok">Save {save}%</span> : null}
              </p>
              <button className={`${rec ? "btn-brass" : "btn-out"} mt-5`}>Buy {b.credits === 1 ? "1 credit" : `${b.credits} credits`}</button>
            </form>
          );
        })}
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
                    <td className="py-2.5 capitalize">{p.status === "successful" ? "Paid" : p.status === "pending" ? "Not confirmed" : p.status}</td>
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
