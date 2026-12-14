import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SHOWCASE } from "@/lib/showcase";
import { GuidePicker } from "./GuidePicker";

export const metadata: Metadata = {
  title: "How to photograph a product for 3D",
  description: "Four photos and a tape measure: how to shoot bags, shoes, furniture, electronics, appliances and décor so SeeAm makes a clean, true-to-size 3D model.",
};

const DO = [
  ["A plain, light background", "A white or light wall, or a bedsheet behind the product. Nothing patterned."],
  ["Soft, even light", "Daylight near a window or an open door. No flash, no strong sun across the product."],
  ["The whole product in frame", "Leave a hand’s width of space all round. Don’t cut off legs, handles or feet."],
  ["Phone at the product’s middle height", "Crouch for low items like tables and stools. Hold the phone level, not tilted."],
  ["Same distance for every side", "Walk around the product instead of turning it, if you can."],
] as const;

const AVOID = [
  ["Other things in the photo", "Move chairs, boxes, people and plants out of the shot."],
  ["Dark or blurry photos", "Hold still, tap the product to focus, and take two if unsure."],
  ["Zoom and wide-angle modes", "Use the normal camera. Zoom and 0.5× bend the shape."],
  ["Shiny, glass or see-through parts", "These don’t model well. Mention glass tops in the description."],
] as const;

export default function PhotoGuidePage() {
  return (
    <div className="relative min-h-full overflow-clip">
      <div className="spot -top-48 h-[560px] w-[860px]" aria-hidden="true" />
      <header className="relative mx-auto flex max-w-5xl items-center justify-between px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2 sm:px-6">
        <Logo size={24} />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link href="/dashboard/products/new" className="btn-quiet -mr-3">
            Start a listing
          </Link>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-5xl px-5 pb-16 sm:px-6">
        <section className="max-w-2xl pt-10 sm:pt-14">
          <h1 className="cond text-[52px] sm:text-[72px]">Photos that make a great model</h1>
          <p className="mt-4 text-[17px] text-ink-2">
            The 3D model is only as good as your photos and measurements. Pick the kind of product you sell to see the four photos to take and exactly where
            to measure it.
          </p>
        </section>

        <section className="mt-10">
          <GuidePicker products={SHOWCASE} />
        </section>

        <div className="mt-14 grid gap-12 md:grid-cols-2">
          <section>
            <h2 className="text-[19px] font-semibold">Do</h2>
            <ul className="mt-3 border-t border-line">
              {DO.map(([t, d]) => (
                <li key={t} className="flex gap-3.5 border-b border-line py-3.5">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="mt-0.5 shrink-0 text-ok" aria-hidden="true">
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                  <span>
                    <span className="block font-semibold">{t}</span>
                    <span className="block text-[14.5px] text-ink-2">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="text-[19px] font-semibold">Avoid</h2>
            <ul className="mt-3 border-t border-line">
              {AVOID.map(([t, d]) => (
                <li key={t} className="flex gap-3.5 border-b border-line py-3.5">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="mt-0.5 shrink-0 text-bad" aria-hidden="true">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                  <span>
                    <span className="block font-semibold">{t}</span>
                    <span className="block text-[14.5px] text-ink-2">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="panel relative mt-14 overflow-clip p-6 sm:p-8">
          <div className="spot -top-32 h-72 w-[120%]" aria-hidden="true" />
          <div className="relative">
            <h2 className="cond text-[36px]">Measuring, whatever you sell</h2>
            <ul className="mt-3 grid max-w-[70ch] gap-2 text-[15.5px] text-ink-2">
              <li>Measure the product itself, never its box or packaging.</li>
              <li>Width is side to side as you face the front, depth is front to back, height is from the floor or table to the highest point.</li>
              <li>Measure at the widest points, handles and stands included, the way it stands in use.</li>
              <li>Round to the nearest half centimetre. Inches are fine; the app converts them.</li>
            </ul>
            <Link href="/dashboard/products/new" className="btn-brass mt-5">
              Start a listing
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
