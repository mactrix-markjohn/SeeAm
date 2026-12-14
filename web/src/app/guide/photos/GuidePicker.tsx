"use client";

import { useState } from "react";
import { Showcase } from "@/components/landing/Showcase";
import type { GuideProduct } from "@/lib/showcase";

const ANGLE_KEYS = ["front", "left", "back", "right"] as const;
/** "Leather handbag" -> "leather handbag", but "43-inch LED TV" keeps its capitals. */
const lower = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** Pick a kind of product; see the four photos to take and exactly where to measure it. */
export function GuidePicker({ products }: { products: GuideProduct[] }) {
  const [index, setIndex] = useState(0);
  const p = products[index];

  return (
    <div>
      <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:grid lg:grid-cols-8" role="tablist" aria-label="Kinds of product">
        {products.map((x, i) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={i === index}
            aria-controls="guide-panel"
            onClick={() => setIndex(i)}
            className={`group flex w-[96px] shrink-0 flex-col items-center rounded-[var(--r-panel)] border px-1.5 pt-2 pb-2 text-center transition-colors lg:w-auto ${
              i === index ? "border-brass/70 bg-raised" : "border-line hover:border-line-strong"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={x.thumb} alt="" className={`h-10 w-full object-contain ${i === index ? "" : "opacity-60 group-hover:opacity-90"}`} />
            <span className={`mt-1.5 block w-full truncate text-[12.5px] font-semibold ${i === index ? "text-ink" : "text-ink-2"}`}>{x.category}</span>
          </button>
        ))}
      </div>

      <div id="guide-panel" role="tabpanel" className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section>
          <h2 className="cond text-[34px] sm:text-[42px]">Take four photos of the {lower(p.name)}</h2>
          <p className="mt-2 text-[15.5px] text-ink-2">Walk around it, keeping the same distance. The first photo is needed; all four give the best model.</p>
          <ol className="mt-5 grid grid-cols-2 gap-2.5">
            {ANGLE_KEYS.map((k, i) => (
              <li key={k}>
                <div className="overflow-clip rounded-[var(--r-panel)] border border-line bg-raised">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/guide/${p.id}-${k}.webp`} alt={`${p.angles[i]} photo of the ${lower(p.name)}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                </div>
                <p className="mt-2 flex items-baseline gap-2">
                  <span className="figure text-[22px] text-brass">{i + 1}</span>
                  <span className="font-semibold">{p.angles[i]}</span>
                  {i === 0 && <span className="text-[13px] text-ink-3">needed</span>}
                </p>
              </li>
            ))}
          </ol>
          <ul className="mt-5 grid gap-2 text-[15px] text-ink-2">
            {p.tips.map((t) => (
              <li key={t} className="flex gap-2.5">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="mt-[3px] shrink-0 text-ok" aria-hidden="true">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
                {t}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="cond text-[34px] sm:text-[42px]">Then measure it</h2>
          <p className="mt-2 text-[15.5px] text-ink-2">Use a tape measure, in cm or inches. These three numbers set the exact size buyers see in their space.</p>
          <div className="stage-floor mt-5 overflow-clip rounded-[var(--r-panel)] border border-line p-2">
            <Showcase key={p.id} products={[p]} guide />
          </div>
          <dl className="mt-5 border-t border-line">
            {(
              [
                ["Width", p.w, p.measure.w],
                ["Depth", p.d, p.measure.d],
                ["Height", p.h, p.measure.h],
              ] as const
            ).map(([label, v, how]) => (
              <div key={label} className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-baseline gap-3 border-b border-line py-3">
                <dt className="font-semibold">{label}</dt>
                <dd className="text-[15px] text-ink-2">{how}</dd>
                <dd className="figure text-[22px] text-brass">
                  {fmt(v)}
                  <span className="ml-1 text-[13px] font-medium text-ink-3" style={{ fontStretch: "100%" }}>
                    cm
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
