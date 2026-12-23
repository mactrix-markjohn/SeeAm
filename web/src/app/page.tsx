import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { currentVendor } from "@/lib/auth";
import { baseUrl } from "@/lib/url";
import { BUNDLES } from "@/lib/payments";
import { formatNaira } from "@/lib/util";
import { Logo } from "@/components/Logo";
import { ShopAvatar } from "@/components/ShopAvatar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Showcase } from "@/components/landing/Showcase";
import { SHOWCASE } from "@/lib/showcase";

export const metadata: Metadata = {
  title: "SeeAm: let buyers see it at real size before they pay",
  description:
    "Furniture, bags, shoes, electronics, décor, kitchenware: turn a few phone photos into a true-to-size 3D model and one link. Buyers open it from WhatsApp and place it in their own space.",
};

/** The live demonstration's order: one product per category. */
const ORDER = ["coffee-table", "bed", "handbag", "sneaker", "tv", "blender", "flower-vase", "plant"];
const PRODUCTS = ORDER.map((id) => SHOWCASE.find((p) => p.id === id)!);

/** Products shown side by side at true relative scale in the closing section (heights in cm). */
const LINEUP = [
  { name: "Queen bed", img: "/home/bed.webp", h: 135 },
  { name: "Potted plant", img: "/home/plant.webp", h: 84.1 },
  { name: "43-inch TV", img: "/home/tv.webp", h: 64.5 },
  { name: "Vase with flowers", img: "/home/flower-vase.webp", h: 48.7 },
  { name: "Blender", img: "/home/blender.webp", h: 42 },
  { name: "Handbag", img: "/home/handbag.webp", h: 37.6 },
  { name: "Sneaker", img: "/home/sneaker.webp", h: 15.3 },
];

/** Categories shown in the "what works" gallery; images are the example models. */
const CATEGORIES_SHOWN = [
  { name: "Furniture", examples: "Beds, sofas, tables, wardrobes", img: "/home/bed.webp" },
  { name: "Bags", examples: "Handbags, totes, backpacks", img: "/home/handbag.webp" },
  { name: "Shoes", examples: "Sneakers, heels, sandals", img: "/home/sneaker.webp" },
  { name: "Electronics", examples: "TVs, speakers, standing fans", img: "/home/tv.webp" },
  { name: "Kitchen appliances", examples: "Blenders, microwaves, kettles", img: "/home/blender.webp" },
  { name: "Home décor", examples: "Vases, mirrors, frames, lamps", img: "/home/flower-vase.webp" },
  { name: "Plants and pots", examples: "Indoor plants, planters", img: "/home/plant.webp" },
  { name: "And more", examples: "If it has a size, it fits", img: null },
] as const;

/** An example seller inbox: different buyers, different products, the same question. */
const INBOX = [
  { name: "Chioma", thumb: "/home/bed.webp", text: "Will the bed fit in my room? It’s 12 by 12 feet", time: "10:42", unread: 2 },
  { name: "Tunde", thumb: "/home/handbag.webp", text: "Can the bag carry my 13-inch laptop?", time: "10:31", unread: 1 },
  { name: "Amaka", thumb: "/home/sneaker.webp", text: "How long is the sneaker, heel to toe?", time: "09:58", unread: 1 },
  { name: "Musa", thumb: "/home/tv.webp", text: "Is the TV really 43 inches or is it the picture?", time: "09:14", unread: 0 },
  { name: "Bisi", thumb: "/home/flower-vase.webp", text: "Abeg send a video with tape so I can see the size", time: "Yesterday", unread: 0 },
] as const;

const FAQ = [
  [
    "What kinds of products work?",
    "Most physical things you can photograph from a few sides: furniture, bags and luggage, shoes, electronics and gadgets, home décor, kitchenware, plants and pots, lamps, toys and more. Very shiny, glass or see-through items don’t model well yet.",
  ],
  [
    "Do my buyers need to install an app?",
    "No. Your link opens in the phone’s browser, including straight from WhatsApp and Instagram. Turning the product in 3D works on any modern phone. Placing it in the room works on most Android phones with Google’s AR support and on iPhones.",
  ],
  [
    "How accurate is the size?",
    "The 3D model is scaled to the width, depth and height you enter, and buyers can’t stretch it in their room. Measure with a tape and the product appears at that size on their floor.",
  ],
  [
    "What if the model doesn’t look right?",
    "You check every model before buyers see it. If it’s off, a paid credit includes a second version from the same photos. New photos use another credit. If we can’t make a model, you get the credit back.",
  ],
  [
    "How do buyers pay me?",
    "The same way they do now. “Chat with the seller” opens your WhatsApp with the product and link already in the message. You agree price, payment and delivery directly.",
  ],
  [
    "How long does a listing take?",
    "Taking the photos and entering the size takes a few minutes. The 3D model is usually ready within 5 to 10 minutes, and you can leave the page while it’s made.",
  ],
  [
    "What kind of photos do I need?",
    "Two to four photos from your phone: the front, plus the sides and back if you can, on a plain light background. The photo guide shows exactly how.",
  ],
] as const;

function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="mt-[3px] shrink-0 text-brass" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export default async function Home() {
  const vendor = await currentVendor();
  const start = vendor ? "/dashboard/products/new" : "/join";
  const startLabel = vendor ? "Create your first listing" : "Join the WhatsApp group";
  const origin = await baseUrl();
  const qr = Object.fromEntries(
    await Promise.all(
      PRODUCTS.map(async (p) => [
        p.id,
        await QRCode.toDataURL(`${origin}/?product=${p.id}`, { margin: 1, width: 400, color: { dark: "#121317", light: "#f2f0ea" } }),
      ]),
    ),
  );

  return (
    <div className="relative min-h-full overflow-clip">
      {/* ───────── Navigation ───────── */}
      <header className="sticky top-0 z-40 border-b border-line/60 bg-floor/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5 sm:px-8">
          <Logo size={24} />
          <nav aria-label="Main" className="hidden items-center gap-8 text-[15px] text-ink-2 md:flex">
            <a href="#how" className="no-underline hover:text-ink">
              How it works
            </a>
            <a href="#buyers" className="no-underline hover:text-ink">
              What buyers see
            </a>
            <a href="#pricing" className="no-underline hover:text-ink">
              Pricing
            </a>
            <a href="#questions" className="no-underline hover:text-ink">
              Questions
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {vendor ? (
              <Link href="/dashboard" className="flex items-center gap-2.5 text-[15px] font-medium text-ink-2 no-underline hover:text-ink">
                Dashboard
                <ShopAvatar name={vendor.business_name ?? "Shop"} size={34} />
              </Link>
            ) : (
              <>
                <Link href="/login" className="btn-quiet hidden sm:inline-flex">
                  Log in
                </Link>
                <Link href="/join" className="btn-brass min-h-10 px-4 text-[14.5px]">
                  Join the group
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* ───────── First viewport: the product, live, at real size ───────── */}
        <section className="relative">
          <div className="spot top-[8%] left-[68%] h-[760px] w-[1100px]" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-6 px-5 pt-8 pb-20 sm:px-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-[auto_auto] lg:pt-16 lg:pb-28">
            <div className="lg:self-end">
              <h1 className="cond text-[44px] sm:text-[72px] lg:text-[58px] xl:text-[68px] 2xl:text-[84px]">
                <span className="rise block">Let buyers see it</span>
                <span className="rise block [animation-delay:90ms]">at its real size</span>
                <span className="rise block text-brass [animation-delay:180ms]">before they pay.</span>
              </h1>
            </div>

            {/* On phones the live product follows the headline, so it is in the first screen. */}
            <div className="rise lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center [animation-delay:150ms]">
              <Showcase products={PRODUCTS} qr={qr} />
            </div>

            <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
              <p className="rise mt-2 max-w-[46ch] lg:mt-0 text-[18px] leading-relaxed text-ink-2 [animation-delay:280ms]">
                Take a few phone photos of anything you sell and enter its size. SeeAm turns them into a true-to-size 3D model with one link. Buyers
                place it in their own space from WhatsApp, then message you already sure it fits.
              </p>
              <div className="rise mt-8 flex flex-wrap gap-3 [animation-delay:360ms]">
                <Link href={start} className="btn-brass">
                  {startLabel}
                </Link>
                <Link href="/v/demo-store" className="btn-out">
                  See an example shop
                </Link>
              </div>
              <ul className="rise mt-9 flex flex-wrap gap-x-6 gap-y-2.5 text-[15px] text-ink-2 [animation-delay:440ms]">
                {["No app for your buyers", "Android and iPhone", `${formatNaira(BUNDLES[0].priceNgn)} per listing`].map((t) => (
                  <li key={t} className="flex gap-2">
                    <Check />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ───────── The question that stalls sales ───────── */}
        <section className="border-t border-line bg-raised/40">
          <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:py-32">
            <div>
              <h2 className="cond text-[46px] sm:text-[64px]">Every buyer asks the same question.</h2>
              <p className="mt-6 max-w-[50ch] text-[17px] leading-relaxed text-ink-2">
                How big is it, really? Photos show what a product looks like. They can’t show its size. Will the table fit in front of the sofa? Will a laptop go in
                the bag? Is the speaker as big as it looks? So the chat goes back and forth, the buyer asks for a video with a tape measure, and too often
                the sale stops at “let me think about it”.
              </p>
              <p className="mt-5 max-w-[50ch] text-[17px] leading-relaxed text-ink">
                With SeeAm you send one link instead. The buyer turns the product around and places it in their own space, at its real size, and decides.
              </p>
            </div>

            <figure className="relative mx-auto w-full max-w-[460px]">
              <div className="overflow-clip rounded-[18px] border border-line bg-[var(--chat-bg)] shadow-[0_30px_60px_-30px_rgba(0,0,0,.8)]">
                <div className="flex items-center justify-between border-b border-line bg-raised px-4 py-3.5">
                  <p className="text-[17px] font-semibold">Chats</p>
                  <p className="text-[12.5px] text-ink-3">Your shop’s WhatsApp</p>
                </div>
                <ul>
                  {INBOX.map((c) => (
                    <li key={c.name} className="flex items-center gap-3 border-b border-line/70 px-4 py-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-clip rounded-full border border-line-strong bg-[var(--avatar-bg)]">
                        <img src={c.thumb} alt="" className="h-8 w-8 object-contain" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="text-[15px] font-semibold">{c.name}</span>
                          <span className={`text-[12px] ${c.unread ? "text-[#25d366]" : "text-ink-3"}`}>{c.time}</span>
                        </span>
                        <span className="flex items-center justify-between gap-3">
                          <span className="truncate text-[14px] text-ink-2">{c.text}</span>
                          {c.unread ? (
                            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#25d366] px-1.5 text-[11px] font-bold text-[#0b2e17]">
                              {c.unread}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="bg-raised px-4 py-4">
                  <p className="text-[12.5px] text-ink-3">Your reply to all of them</p>
                  <div className="mt-2 ml-auto w-[86%] rounded-[10px] rounded-tr-[3px] bg-[var(--chat-out)] p-2">
                    <div className="stage-floor flex h-24 items-center justify-center overflow-clip rounded-[7px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/home/handbag.webp" alt="" className="h-[92px] object-contain" />
                    </div>
                    <p className="mt-2 px-1 text-[14px] font-semibold">Leather handbag, ₦45,000</p>
                    <p className="px-1 text-[12.5px] text-ink-2">See it at real size: 34 wide, 19.2 deep, 37.6 cm high.</p>
                  </div>
                </div>
              </div>
              <figcaption className="mt-3 text-center text-[13px] text-ink-3">An example inbox, and the kind of link that answers it.</figcaption>
            </figure>
          </div>
        </section>

        {/* ───────── What the vendor hands every buyer ───────── */}
        <section id="buyers" className="relative scroll-mt-16 border-t border-line">
          <div className="spot top-[20%] left-[30%] h-[700px] w-[900px]" aria-hidden="true" />
          <div className="relative mx-auto max-w-7xl px-5 py-24 sm:px-8 lg:py-32">
            <h2 className="cond max-w-[17ch] text-[46px] sm:text-[64px]">This is what your buyers see when they tap your link.</h2>
            <p className="mt-6 max-w-[56ch] text-[17px] leading-relaxed text-ink-2">
              One link in your chat gives every customer this. It opens in their phone’s browser, so there’s nothing to install or sign up for.
            </p>

            <div className="mt-16 grid grid-cols-[minmax(0,1fr)] items-center gap-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
              <div className="flex justify-center gap-3 sm:gap-8">
                <Phone>
                  <div className="flex h-full flex-col bg-floor">
                    <div className="flex items-center gap-2 px-4 pt-9 text-[11px] text-ink-2">
                      <ShopAvatar name="Ada Furniture" size={18} />
                      Ada Furniture
                    </div>
                    <div className="stage-floor relative mx-2 mt-3 h-[44%] rounded-[6px]">
                      <div className="rule absolute top-[10%] right-[12%] left-[12%] scale-90 [--rule-bg:var(--floor)]">
                        <span className="!text-[10px]">120.2 cm wide</span>
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/home/table.webp" alt="" className="absolute inset-x-0 bottom-[10%] mx-auto w-[86%]" />
                    </div>
                    <div className="px-4 pt-3">
                      <p className="cond text-[22px]">Modern coffee table</p>
                      <p className="mt-1 text-[13px] font-semibold text-brass">₦120,000</p>
                      <div className="mt-2.5 grid grid-cols-3 gap-1 border-y border-line py-1.5 text-[9px] text-ink-2 sm:text-[10px]">
                        {[
                          ["120.2", "Width"],
                          ["60", "Depth"],
                          ["39", "Height"],
                        ].map(([v, l]) => (
                          <span key={l}>
                            <span className="figure block text-[14px] text-ink sm:text-[17px]">{v}</span>
                            {l}
                          </span>
                        ))}
                      </div>
                      <span className="mt-3 flex h-8 items-center justify-center rounded-[3px] bg-brass-fill text-[11px] font-semibold text-brass-ink">
                        See it in your space
                      </span>
                      <span className="mt-1.5 flex h-8 items-center justify-center rounded-[3px] border border-line-strong text-[11px] font-semibold">
                        Chat with the seller
                      </span>
                    </div>
                  </div>
                </Phone>
                <Phone className="mt-10 sm:mt-14">
                  <div className="relative h-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/home/room-view.webp" alt="The coffee table placed in a living room through the phone’s camera" className="absolute inset-0 h-full w-full object-cover" />
                    <span className="absolute top-9 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-[10.5px] whitespace-nowrap text-white backdrop-blur-sm">
                      Shown at real size
                    </span>
                    <span className="absolute right-3 bottom-[24%] rounded-[3px] border border-brass/60 bg-floor/85 px-1.5 py-0.5 text-[10px] font-semibold text-brass">
                      120.2 cm
                    </span>
                  </div>
                </Phone>
              </div>

              <ol className="border-t border-line">
                {[
                  ["Opens from your chat", "Paste one link into WhatsApp or Instagram. It opens in the phone’s browser, with nothing for your buyer to install."],
                  ["Your product, every side", "They turn it with one finger to see the legs, the back and the finish you photographed, without asking you for another picture."],
                  ["In their space, at your size", "The camera places it on their floor, table or shelf at exactly the size you measured, so “will it fit?” answers itself."],
                  ["Straight back to your WhatsApp", "“Chat with the seller” opens your WhatsApp with the product and link already in the message, ready to close the sale."],
                ].map(([t, d]) => (
                  <li key={t} className="border-b border-line py-5">
                    <p className="text-[19px] font-semibold">{t}</p>
                    <p className="mt-1.5 max-w-[48ch] text-[15.5px] text-ink-2">{d}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ───────── How a listing is made ───────── */}
        <section id="how" className="scroll-mt-16 border-t border-line bg-raised/40">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 lg:py-32">
            <div className="grid gap-6 lg:grid-cols grid-cols-[minmax(0,1fr)]-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
              <h2 className="cond text-[46px] sm:text-[64px]">From four photos to a link buyers trust.</h2>
              <p className="max-w-[50ch] text-[17px] leading-relaxed text-ink-2 lg:justify-self-end">
                Everything happens on your phone. You need the product, a plain wall and a tape measure. We make the model; you check it before anyone sees it.
              </p>
            </div>

            <div className="mt-16 grid gap-x-6 grid-cols-[minmax(0,1fr)] gap-y-14 md:grid-cols-2 xl:grid-cols-4">
              <Step n="1" title="Take the photos" body="The front, and the sides and back if you can. The app checks each photo for light and sharpness.">
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ["front", "Front"],
                      ["left", "Left"],
                      ["back", "Back"],
                      ["right", "Right"],
                    ] as const
                  ).map(([id, l]) => (
                    <div key={id} className="relative overflow-clip rounded-[4px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/guide/handbag-${id}.webp`} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
                      <span className="tag absolute top-1 left-1 min-h-5 bg-floor/80 px-1.5 text-[10.5px]">{l}</span>
                    </div>
                  ))}
                </div>
              </Step>

              <Step n="2" title="Enter its real size" body="Width, depth and height from your tape measure, in cm or inches. This is the size buyers will see.">
                <div className="grid gap-0 border-t border-line">
                  {(
                    [
                      ["Width", "34", true],
                      ["Depth", "19.2", false],
                      ["Height", "37.6", false],
                    ] as const
                  ).map(([l, v, on]) => (
                    <div key={l} className={`flex items-baseline justify-between border-b py-2 ${on ? "border-brass" : "border-line"}`}>
                      <span className="text-[13px] text-ink-2">{l}</span>
                      <span className={`figure text-[30px] ${on ? "text-brass" : ""}`}>
                        {v}
                        <span className="ml-1 text-[12px] font-medium text-ink-3" style={{ fontStretch: "100%" }}>
                          cm
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </Step>

              <Step n="3" title="Check the model" body="Turn it around and try it in your own shop. Approve it, or try a second version made from the same photos.">
                <div className="stage-floor relative h-[148px] overflow-clip rounded-[4px] border border-line">
                  <div className="rule absolute top-[9%] right-[14%] left-[14%] scale-90">
                    <span className="!text-[10.5px]">34 cm wide</span>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/home/handbag.webp" alt="" className="absolute inset-x-0 bottom-0 mx-auto h-[118px] w-auto" loading="lazy" />
                </div>
                <span className="mt-2 flex h-9 items-center justify-center rounded-[3px] bg-brass-fill text-[13px] font-semibold text-brass-ink">Approve and publish</span>
              </Step>

              <Step n="4" title="Share the link" body="Paste it into WhatsApp chats, your status, Instagram or your website. It shows a rich preview with the product and price.">
                <div className="rounded-[8px] bg-[var(--chat-bg)] p-2">
                  <div className="overflow-clip rounded-[6px] bg-raised-2">
                    <div className="stage-floor flex h-[86px] items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/home/handbag.webp" alt="" className="h-[80px] object-contain" loading="lazy" />
                    </div>
                    <div className="px-2.5 py-2">
                      <p className="text-[12.5px] font-semibold">Leather handbag, ₦45,000</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-ink-2">See it at real size: 34 wide, 19.2 deep, 37.6 cm high.</p>
                      <p className="mt-1 text-[10.5px] text-ink-3">seeam</p>
                    </div>
                  </div>
                </div>
              </Step>
            </div>

            <div className="mt-14 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href={start} className="btn-brass">
                {startLabel}
              </Link>
              <Link href="/guide/photos" className="text-[15.5px] font-semibold text-ink-2 underline decoration-line-strong hover:text-ink">
                Read the photo guide
              </Link>
            </div>
          </div>
        </section>

        {/* ───────── What works well ───────── */}
        <section className="border-t border-line bg-raised/40">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 lg:py-28">
            <div className="grid gap-6 lg:grid-cols grid-cols-[minmax(0,1fr)]-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
              <h2 className="cond text-[46px] sm:text-[64px]">For anything buyers size up before they pay.</h2>
              <p className="max-w-[50ch] text-[17px] leading-relaxed text-ink-2 lg:justify-self-end">
                If you can photograph it from a few sides, buyers can see it at its real size. These are the kinds of products sellers list most.
              </p>
            </div>

            <ul className="mt-14 grid grid-cols-2 gap-px overflow-clip rounded-[var(--r-panel)] border border-line bg-line sm:grid-cols-4">
              {CATEGORIES_SHOWN.map((c) => (
                <li key={c.name} className="stage-floor relative flex min-h-[220px] flex-col justify-between p-4 sm:min-h-[260px] sm:p-5">
                  <div>
                    <p className="text-[17px] font-semibold">{c.name}</p>
                    <p className="mt-0.5 text-[13.5px] text-ink-3">{c.examples}</p>
                  </div>
                  {c.img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.img} alt="" className="mx-auto mt-3 h-[96px] w-auto max-w-[80%] object-contain sm:h-[120px]" loading="lazy" />
                  ) : (
                    <p className="mt-3 text-[14px] text-ink-2">Lamps, toys, sports gear, instruments, baby gear, gift items and more.</p>
                  )}
                </li>
              ))}
            </ul>

            <div className="mt-8 grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-8">
              <p className="text-[15.5px] font-semibold">Not yet</p>
              <p className="max-w-[70ch] text-[15.5px] text-ink-2">
                Glass, mirrors and see-through items, very shiny or very thin wire pieces, and clothes worn on a person. Clothing try-on is planned for
                later, under the name TryAm.
              </p>
            </div>
          </div>
        </section>

        {/* ───────── Pricing ───────── */}
        <section id="pricing" className="relative scroll-mt-16 border-t border-line">
          <div className="spot top-[10%] left-[25%] h-[600px] w-[800px]" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:py-32">
            <div>
              <h2 className="cond text-[46px] sm:text-[64px]">Pay per listing. Nothing monthly.</h2>
              <p className="mt-8 flex items-baseline gap-3">
                <span className="figure text-[96px] text-brass sm:text-[128px]">{formatNaira(BUNDLES[0].priceNgn)}</span>
                <span className="text-[18px] text-ink-2">per listing</span>
              </p>
              <p className="mt-2 max-w-[44ch] text-[16px] text-ink">Sell one ₦45,000 handbag and you’ve covered 30 listings.</p>
              <ul className="mt-6 grid gap-3 text-[16px]">
                {[
                  "The 3D model, scaled to your measurements",
                  "A second version if the first isn’t right",
                  "A check by our team before it goes live",
                  "Hosting, the share link, the QR code and your shop page",
                  "Views, room views and WhatsApp chats for the listing",
                ].map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <Check />
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:pt-24">
              <p className="text-[17px] font-semibold">Save with a bundle</p>
              <table className="mt-3 w-full text-left">
                <thead className="sr-only">
                  <tr>
                    <th>Listings</th>
                    <th>Price</th>
                    <th>Each</th>
                  </tr>
                </thead>
                <tbody>
                  {BUNDLES.map((b) => (
                    <tr key={b.credits} className="border-t border-line last:border-b">
                      <td className="py-5 text-[17px] font-semibold">
                        {b.credits} {b.credits === 1 ? "listing" : "listings"}
                      </td>
                      <td className="figure py-5 text-right text-[36px]">{formatNaira(b.priceNgn)}</td>
                      <td className="w-32 py-5 text-right text-[14.5px] text-ink-3">{formatNaira(Math.round(b.priceNgn / b.credits))} each</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-4 text-[14.5px] text-ink-3">Pay by card, bank transfer or USSD.</p>
              <Link href={start} className="btn-brass mt-8 w-full sm:w-auto">
                {startLabel}
              </Link>
            </div>
          </div>
        </section>

        {/* ───────── Questions ───────── */}
        <section id="questions" className="scroll-mt-16 border-t border-line bg-raised/40">
          <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:py-32">
            <div>
              <h2 className="cond text-[46px] sm:text-[64px]">Questions sellers ask.</h2>
              <p className="mt-6 max-w-[40ch] text-[17px] text-ink-2">
                Anything else? Read the{" "}
                <Link href="/guide/photos" className="text-brass underline">
                  photo guide
                </Link>{" "}
                or look around the{" "}
                <Link href="/v/demo-store" className="text-brass underline">
                  example shop
                </Link>
                .
              </p>
            </div>
            <div className="border-t border-line">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group border-b border-line">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[18px] font-semibold [&::-webkit-details-marker]:hidden">
                    {q}
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="shrink-0 text-ink-3 transition-transform duration-300 group-open:rotate-45"
                      aria-hidden="true"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </summary>
                  <p className="max-w-[62ch] pb-6 text-[16px] leading-relaxed text-ink-2">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ───────── Close: everything at true relative size ───────── */}
        <section className="relative border-t border-line">
          <div className="spot top-[18%] left-1/2 h-[700px] w-[1200px]" aria-hidden="true" />
          <div className="relative mx-auto max-w-7xl px-5 pt-24 pb-20 text-center sm:px-8 lg:pt-32">
            <h2 className="cond mx-auto max-w-[14ch] text-[56px] sm:text-[88px] xl:text-[104px]">Stop answering “how big is it?”</h2>
            <p className="mx-auto mt-6 max-w-[46ch] text-[18px] text-ink-2">Send buyers a link that answers it for you, whatever you sell.</p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Link href={start} className="btn-brass">
                {startLabel}
              </Link>
              <Link href="/v/demo-store" className="btn-out">
                See an example shop
              </Link>
            </div>
            <p className="mt-4 text-[14.5px] text-ink-3">{formatNaira(BUNDLES[0].priceNgn)} per listing. You check every model before buyers see it.</p>

            <figure className="mt-20">
              <div className="-mx-5 overflow-x-auto px-5 pb-2 [scrollbar-width:none]">
                <ul className="mx-auto flex w-max items-end gap-5 border-b border-line-strong px-2 sm:gap-8" aria-label="Example products at true relative size">
                  {LINEUP.map((it) => (
                    <li key={it.name} className="flex flex-col items-center">
                      <span className="mb-2 text-[12px] font-semibold text-brass">{Math.round(it.h)} cm</span>
                      {/* Heights are drawn to one scale: 2 px per cm on phones, 2.4 px per cm wider up. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={it.img}
                        alt={`${it.name}, ${Math.round(it.h)} cm high`}
                        className="lineup-item w-auto max-w-none object-contain brightness-[.94]"
                        style={{ ["--h" as string]: it.h }}
                        loading="lazy"
                      />
                    </li>
                  ))}
                </ul>
              </div>
              <figcaption className="mt-4 text-[13px] text-ink-3">Example products drawn to one scale, the way buyers see them in their space.</figcaption>
            </figure>
          </div>
        </section>
      </main>

      {/* ───────── Footer ───────── */}
      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-10 px-5 py-14 sm:px-8 md:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]">
          <div>
            <Logo size={28} />
            <p className="mt-3 max-w-[34ch] text-[15px] text-ink-2">True-to-size 3D and room view for products sold on WhatsApp and Instagram. SeeAm is Pidgin for “see it”.</p>
          </div>
          <nav aria-label="For sellers">
            <p className="text-[14px] font-semibold">For sellers</p>
            <ul className="mt-3 grid gap-2 text-[15px] text-ink-2">
              <li>
                <Link href={start} className="no-underline hover:text-ink">
                  {vendor ? "Create a listing" : "Join the WhatsApp group"}
                </Link>
              </li>
              <li>
                <a href="#pricing" className="no-underline hover:text-ink">
                  Pricing
                </a>
              </li>
              <li>
                <Link href="/guide/photos" className="no-underline hover:text-ink">
                  Photo guide
                </Link>
              </li>
              <li>
                <Link href="/login" className="no-underline hover:text-ink">
                  Log in
                </Link>
              </li>
            </ul>
          </nav>
          <nav aria-label="See it working">
            <p className="text-[14px] font-semibold">See it working</p>
            <ul className="mt-3 grid gap-2 text-[15px] text-ink-2">
              <li>
                <Link href="/v/demo-store" className="no-underline hover:text-ink">
                  Example shop
                </Link>
              </li>
              <li>
                <a href="#buyers" className="no-underline hover:text-ink">
                  What your buyers see
                </a>
              </li>
              <li>
                <a href="#questions" className="no-underline hover:text-ink">
                  Questions
                </a>
              </li>
            </ul>
          </nav>
        </div>
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 border-t border-line px-5 py-6 text-[13px] text-ink-3 sm:px-8">
          <span>© 2026 SeeAm</span>
          <span className="max-w-[80ch]">
            Example 3D models: Poly Haven and Khronos glTF samples (CC0); sneaker by Shopify (CC BY 4.0); handbag, bed, TV and blender made from AI
            product photos with SeeAm’s own photo-to-3D step. Prices and numbers shown are examples.
          </span>
        </div>
      </footer>
    </div>
  );
}

function Phone({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`relative aspect-[9/19.5] w-[156px] shrink-0 rounded-[28px] border border-line-strong bg-black p-[6px] shadow-[0_40px_80px_-30px_rgba(0,0,0,.5)] sm:w-[230px] sm:rounded-[34px] sm:p-[7px] ${className}`}
    >
      <div className="relative h-full overflow-clip rounded-[22px] sm:rounded-[27px]">
        {children}
        <span className="absolute top-2 left-1/2 h-[18px] w-[64px] -translate-x-1/2 rounded-full bg-black" aria-hidden="true" />
      </div>
    </div>
  );
}

function Step({ n, title, body, children }: { n: string; title: string; body: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex flex-col justify-center rounded-[10px] md:h-[212px] border border-line bg-floor p-3">{children}</div>
      <p className="mt-5 flex items-baseline gap-3">
        <span className="figure text-[30px] text-brass">{n}</span>
        <span className="text-[19px] font-semibold">{title}</span>
      </p>
      <p className="mt-1.5 max-w-[40ch] text-[15px] text-ink-2">{body}</p>
    </div>
  );
}
