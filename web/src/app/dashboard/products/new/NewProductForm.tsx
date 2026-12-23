"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ANGLES, CATEGORIES, categoryById, sizeSide, type AngleId } from "@/lib/categories";
import { preparePhoto, uploadWithRetry, type PreparedPhoto } from "@/lib/client-photo";
import { SHOWCASE } from "@/lib/showcase";

type Unit = "cm" | "in";
const IN_TO_CM = 2.54;
const STEPS = ["Photos", "Size", "Details"] as const;
type Dim = "width" | "depth" | "height";
const DIMS: [Dim, string][] = [
  ["width", "Width"],
  ["depth", "Depth"],
  ["height", "Height"],
];

const TIPS = [
  ["A plain, light background", "A white wall or sheet works well."],
  ["Soft, even light", "Daylight near a window. No flash."],
  ["The whole product in frame", "Leave space around it. Don’t cut off legs or handles."],
  ["Phone at product height", "Crouch for low items and keep the phone level."],
] as const;

export function NewProductForm({ credits, trial, initialCategory }: { credits: number; trial: boolean; initialCategory?: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState(CATEGORIES.some((c) => c.id === initialCategory) ? initialCategory! : "bag");
  const [unit, setUnit] = useState<Unit>("cm");
  const [dims, setDims] = useState<Record<Dim, string>>({ width: "", depth: "", height: "" });
  const [photos, setPhotos] = useState<Partial<Record<AngleId, PreparedPhoto>>>({});
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cat = categoryById(category);
  const driver = sizeSide(category, { width: Number(dims.width), height: Number(dims.height), depth: Number(dims.depth) });
  const driverKnown = cat.sizeFrom !== "longest" || DIMS.every(([d]) => Number(dims[d]) > 0);
  const photoCount = Object.keys(photos).length;
  const busy = progress !== null;

  async function onPhoto(angle: AngleId, file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const prepared = await preparePhoto(file);
      setPhotos((p) => ({ ...p, [angle]: prepared }));
    } catch {
      setError("We couldn’t read that photo. Try another one.");
    }
  }

  function removePhoto(angle: AngleId) {
    setPhotos((prev) => {
      const next = { ...prev };
      delete next[angle];
      return next;
    });
  }

  function nudge(d: Dim, by: number) {
    setDims((s) => {
      const v = Math.max(0, Math.round(((Number(s[d]) || 0) + by) * 10) / 10);
      return { ...s, [d]: String(v) };
    });
  }

  function validStep(i: number) {
    setError(null);
    if (i === 0) {
      if (!photos.front) return setError("Add a photo of the front."), false;
      if (photoCount < 2) return setError("Add at least one more side, so the 3D model has depth."), false;
    }
    if (i === 1) {
      const inputs = DIMS.map(([d]) => formRef.current?.elements.namedItem(d) as HTMLInputElement | null);
      for (const el of inputs) if (el && !el.reportValidity()) return false;
    }
    return true;
  }

  function next() {
    if (!validStep(step)) return;
    setStep((s) => s + 1);
    window.scrollTo({ top: 0 });
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step < 2) return next();
    if (!validStep(0)) return setStep(0);
    if (!validStep(1)) return setStep(1);

    const f = new FormData(e.currentTarget);
    const toCm = (v: string) => {
      const n = Number(v);
      return unit === "in" ? Math.round(n * IN_TO_CM * 10) / 10 : n;
    };
    const price = String(f.get("price") ?? "").replace(/[^\d]/g, "");

    try {
      setProgress("Saving the details");
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: f.get("name"),
          category,
          price_ngn: price ? Number(price) : null,
          description: f.get("description"),
          variant: f.get("variant"),
          height_cm: toCm(dims.height),
          width_cm: toCm(dims.width),
          depth_cm: toCm(dims.depth),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not save the product. Check the fields.");
      const id = body.id as string;

      const entries = Object.entries(photos) as [AngleId, PreparedPhoto][];
      for (const [i, [angle, photo]] of entries.entries()) {
        await uploadWithRetry(
          `/api/products/${id}/photos`,
          () => {
            const fd = new FormData();
            fd.set("angle", angle);
            fd.set("file", photo.blob, `${angle}.jpg`);
            return fd;
          },
          (p) => setProgress(`Uploading photo ${i + 1} of ${entries.length}, ${Math.round(p * 100)}%`),
        );
      }

      if (credits > 0) {
        setProgress("Starting your 3D model");
        const g = await fetch(`/api/products/${id}/generate`, { method: "POST", body: "{}" });
        if (!g.ok) throw new Error((await g.json()).error ?? "Could not start the 3D model");
      }
      router.push(`/dashboard/products/${id}`);
    } catch (err) {
      setError((err as Error).message);
      setProgress(null);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate={step < 2} className="mx-auto flex min-h-[calc(100dvh-170px)] max-w-2xl flex-col">
      <div className="flex items-center justify-between gap-3">
        {step === 0 ? (
          <Link href="/dashboard" className="btn-quiet -ml-3">
            Cancel
          </Link>
        ) : (
          <button type="button" className="btn-quiet -ml-3" onClick={() => setStep((s) => s - 1)} disabled={busy}>
            Back
          </button>
        )}
        <p className="text-[14px] text-ink-2">
          Step {step + 1} of 3<span className="text-ink-3">: {STEPS[step]}</span>
        </p>
      </div>
      <ol className="mt-2 grid grid-cols-3 gap-1.5" aria-hidden="true">
        {STEPS.map((s, i) => (
          <li key={s} className={`h-[3px] rounded-full ${i <= step ? "bg-brass-fill" : "bg-line"}`} />
        ))}
      </ol>

      {/* Step 1: photos */}
      <section hidden={step !== 0} className="mt-6">
        <div>
          <h1 className="cond text-[46px] sm:text-[56px]">What are you listing?</h1>
          <p className="mt-3 text-[15.5px] text-ink-2">Pick the closest kind of product. The photo boxes below show what each photo should look like.</p>
        </div>

        <div className="-mx-5 mt-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="radiogroup" aria-label="Kind of product">
          {CATEGORIES.map((c) => {
            const ex = SHOWCASE.find((x) => x.id === c.example);
            const on = c.id === category;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setCategory(c.id)}
                className={`flex min-h-12 shrink-0 items-center gap-2 rounded-full border py-1 pr-4 pl-1.5 text-[14.5px] font-medium transition-colors ${
                  on ? "border-brass bg-brass-soft text-ink" : "border-line-strong text-ink-2 hover:text-ink"
                }`}
              >
                {ex ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={ex.thumb} alt="" className="h-9 w-9 rounded-full bg-raised object-contain p-0.5" />
                ) : (
                  <span className="h-9 w-9 rounded-full bg-raised" />
                )}
                {c.label}
              </button>
            );
          })}
        </div>

        <h2 className="cond mt-10 text-[34px] sm:text-[40px]">Take its photos</h2>
        <p className="mt-2 text-[15.5px] text-ink-2">
          The first photo is needed; all four sides give the best model.{cat.photoTip ? ` ${cat.photoTip}` : ""}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {ANGLES.map((a, ai) => {
            const p = photos[a.id];
            const label = cat.angles?.[ai] ?? a.label;
            return (
              <div key={a.id}>
                <label
                  className={`relative flex aspect-[3/4] cursor-pointer flex-col justify-between overflow-clip rounded-[var(--r-panel)] border p-3.5 transition-colors focus-within:outline-2 focus-within:outline-brass ${
                    p ? "border-line" : "border-dashed border-line-strong bg-raised hover:border-brass"
                  }`}
                >
                  {p ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.previewUrl} alt={`${label} photo`} className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <>
                      {/* A faint example of this exact photo, for this kind of product. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/guide/${cat.example}-${a.id}.webp`}
                        alt=""
                        className="pointer-events-none absolute inset-x-0 top-[22%] h-[52%] w-full object-cover opacity-30 mix-blend-multiply"
                      />
                      <span className="relative flex h-11 w-11 items-center justify-center rounded-full border border-line-strong bg-raised text-brass" aria-hidden="true">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
                          <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" />
                          <circle cx="12" cy="13" r="3.5" />
                        </svg>
                      </span>
                      <span className="relative">
                        <span className="block text-[17px] font-semibold">
                          {label}
                          {a.required && <span className="ml-1.5 text-[13px] font-medium text-brass">needed</span>}
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-ink-3">{ai === 0 ? "Straight on, phone at product height" : "Walk a quarter turn round"}</span>
                      </span>
                    </>
                  )}
                  {p && <span className="tag relative self-start bg-floor/80 text-ink">{label}</span>}
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => onPhoto(a.id, e.target.files?.[0])} />
                </label>
                {p && (
                  <button type="button" className="mt-1 min-h-9 text-[14px] font-medium text-ink-2 underline hover:text-ink" onClick={() => removePhoto(a.id)}>
                    Remove
                  </button>
                )}
                {p?.warnings.map((w) => (
                  <p key={w} className="mt-1 rounded-[var(--r)] bg-warn-soft px-3 py-2 text-[13px] text-warn">
                    {w} Tap the photo to take it again.
                  </p>
                ))}
              </div>
            );
          })}
        </div>

        <details className="panel mt-4 px-5 py-4">
          <summary className="cursor-pointer text-[16px] font-semibold">How to get a great model</summary>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {TIPS.map(([t, d]) => (
              <li key={t}>
                <p className="font-semibold">{t}</p>
                <p className="text-[14.5px] text-ink-2">{d}</p>
              </li>
            ))}
          </ul>
          <Link href="/guide/photos" target="_blank" className="mt-4 inline-block text-[14.5px] font-semibold text-brass underline">
            See the full photo guide with examples
          </Link>
        </details>
      </section>

      {/* Step 2: size */}
      <section hidden={step !== 1} className="mt-6">
        <div>
          <h1 className="cond text-[46px] sm:text-[56px]">Its real size</h1>
          <p className="mt-3 text-[15.5px] text-ink-2">Measure the full product with a tape, including handles, lids and legs. {cat.sizeFrom === "longest" ? "The longest side" : `The ${driver}`} sets its size in the buyer’s room, so measure that one most carefully.</p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15.5px]">
            Measuring a <span className="font-semibold">{cat.label.toLowerCase()}</span>.{" "}
            <button type="button" className="font-semibold text-brass underline" onClick={() => setStep(0)}>
              Change
            </button>
          </p>
          <div className="flex rounded-[var(--r)] border border-line-strong p-1" role="radiogroup" aria-label="Units">
            {(["cm", "in"] as Unit[]).map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={unit === u}
                onClick={() => setUnit(u)}
                className={`min-h-10 min-w-12 rounded-[3px] px-3 text-[15px] font-semibold ${unit === u ? "bg-brass-fill text-brass-ink" : "text-ink-2"}`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 border-t border-line">
          {DIMS.map(([d, label]) => (
            <div key={d} className="group border-b border-line py-3 focus-within:border-brass">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={d} className="min-w-0 flex-1">
                  <span className="block text-[15px] text-ink-2">
                    {label}
                    {driverKnown && d === driver && <span className="ml-2 text-[13px] font-semibold text-brass">sets the size</span>}
                  </span>
                  <span className="flex items-baseline gap-1.5">
                    <input
                      id={d}
                      name={d}
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min="0.5"
                      max={unit === "cm" ? 1000 : 400}
                      required
                      placeholder="0"
                      value={dims[d]}
                      onChange={(e) => setDims((s) => ({ ...s, [d]: e.target.value }))}
                      style={{ width: `${Math.max(1, dims[d].length) * 0.62 + 0.3}em` }}
                      className="figure max-w-full min-w-0 bg-transparent text-[52px] placeholder:text-ink/20 focus:text-brass focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-[15px] text-ink-2">{unit}</span>
                  </span>
                </label>
                <div className="flex shrink-0 gap-2">
                  <button type="button" aria-label={`${label} minus 1`} onClick={() => nudge(d, -1)} className="h-11 w-11 rounded-full border border-line-strong text-[22px] text-ink-2 hover:border-ink-2 hover:text-ink">
                    −
                  </button>
                  <button type="button" aria-label={`${label} plus 1`} onClick={() => nudge(d, 1)} className="h-11 w-11 rounded-full border border-line-strong text-[22px] text-ink-2 hover:border-ink-2 hover:text-ink">
                    +
                  </button>
                </div>
              </div>
              <p className="mt-1 text-[13.5px] leading-snug text-ink-3">{cat[d]}</p>
            </div>
          ))}
        </div>
        {cat.riskNote && <p className="mt-4 rounded-[var(--r)] border border-line px-4 py-3 text-[14.5px] text-ink-2">{cat.riskNote}</p>}
      </section>

      {/* Step 3: details */}
      <section hidden={step !== 2} className="mt-6">
        <div>
          <h1 className="cond text-[46px] sm:text-[56px]">Name and price</h1>
          <p className="mt-3 text-[15.5px] text-ink-2">This is what buyers see under the 3D model.</p>
        </div>
        <div className="mt-6 grid gap-5">
          <div>
            <label className="field-label" htmlFor="name">
              Product name
            </label>
            <input id="name" name="name" className="field" required minLength={2} maxLength={80} placeholder="Ada armchair" />
          </div>
          <div>
            <label className="field-label" htmlFor="price">
              Price in naira <span className="font-normal text-ink-3">(optional)</span>
            </label>
            <input id="price" name="price" inputMode="numeric" className="field" placeholder="85,000" />
          </div>
          <div>
            <label className="field-label" htmlFor="variant">
              Colour or finish <span className="font-normal text-ink-3">(optional)</span>
            </label>
            <input id="variant" name="variant" className="field" maxLength={60} placeholder="Mustard velvet" />
          </div>
          <div>
            <label className="field-label" htmlFor="description">
              Short description <span className="font-normal text-ink-3">(optional)</span>
            </label>
            <textarea id="description" name="description" className="field min-h-28 py-3.5" maxLength={600} />
          </div>
        </div>
      </section>

      {error && (
        <p className="mt-4 rounded-[var(--r)] bg-bad-soft px-4 py-3 text-[14.5px] text-bad" role="alert">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 -mx-5 mt-auto border-t border-line bg-floor/95 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:-mx-6 sm:px-6">
        <div>
          <button className="btn-brass w-full" disabled={busy} aria-busy={busy}>
            {progress ?? (step < 2 ? "Continue" : credits > 0 ? "Make the 3D model" : "Save as a draft")}
          </button>
        </div>
        {step === 2 && !busy && (
          <p className="mt-2 text-center text-[14px] text-ink-3">
            {credits > 0
              ? `Uses 1 of your ${credits} ${trial ? (credits === 1 ? "free try" : "free tries") : credits === 1 ? "credit" : "credits"}. You check the model before buyers see it.`
              : trial
                ? "You’ve used your free tries. Save this one, then buy a credit to make it."
                : "You have no credits. Buy one to make the 3D model."}
          </p>
        )}
      </div>
    </form>
  );
}
