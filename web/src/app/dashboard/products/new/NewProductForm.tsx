"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ANGLES, CATEGORIES, categoryById, type AngleId } from "@/lib/categories";
import { preparePhoto, uploadWithRetry, type PreparedPhoto } from "@/lib/client-photo";

type Unit = "cm" | "in";
const IN_TO_CM = 2.54;

export function NewProductForm({ credits }: { credits: number }) {
  const router = useRouter();
  const [category, setCategory] = useState("chair");
  const [unit, setUnit] = useState<Unit>("cm");
  const [photos, setPhotos] = useState<Partial<Record<AngleId, PreparedPhoto>>>({});
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cat = categoryById(category);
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

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!photos.front) return setError("Add a front photo.");
    if (photoCount < 2) return setError("Add at least 2 photos (front plus one more side).");

    const f = new FormData(e.currentTarget);
    const toCm = (v: FormDataEntryValue | null) => {
      const n = Number(v);
      return unit === "in" ? Math.round(n * IN_TO_CM * 10) / 10 : n;
    };
    const price = String(f.get("price") ?? "").replace(/[^\d]/g, "");

    try {
      setProgress("Saving details…");
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: f.get("name"),
          category,
          price_ngn: price ? Number(price) : null,
          description: f.get("description"),
          variant: f.get("variant"),
          height_cm: toCm(f.get("height")),
          width_cm: toCm(f.get("width")),
          depth_cm: toCm(f.get("depth")),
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
          (p) => setProgress(`Uploading photo ${i + 1} of ${entries.length}… ${Math.round(p * 100)}%`),
        );
      }

      if (credits > 0) {
        setProgress("Starting 3D generation…");
        const g = await fetch(`/api/products/${id}/generate`, { method: "POST", body: "{}" });
        if (!g.ok) throw new Error((await g.json()).error ?? "Could not start generation");
      }
      router.push(`/dashboard/products/${id}`);
    } catch (err) {
      setError((err as Error).message);
      setProgress(null);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <details className="card p-5" open>
        <summary className="cursor-pointer font-semibold">Photo tips (read before you shoot)</summary>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {[
            ["Plain, light background", "A white wall or sheet works well."],
            ["Even light, no harsh shadows", "Daylight near a window is best. No flash."],
            ["Whole product in frame", "Leave some space around it. Don’t cut off legs or handles."],
            ["Nothing else in the photo", "Remove other items, people and clutter."],
            ["Phone at product height", "Crouch for low items. Keep the phone level."],
            ["Same distance for each side", "Walk around the product, don’t move it if you can help it."],
          ].map(([t, d]) => (
            <li key={t} className="rounded-xl bg-background p-3">
              <p className="font-medium">✓ {t}</p>
              <p className="text-muted">{d}</p>
            </li>
          ))}
        </ul>
      </details>

      <section className="card space-y-4 p-5">
        <h2 className="text-lg font-semibold">1. Product details</h2>
        <div>
          <label className="label" htmlFor="name">Product name</label>
          <input id="name" name="name" className="input" required minLength={2} maxLength={80} placeholder="Ada armchair" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="category">Category</label>
            <select id="category" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="price">Price in ₦ (optional)</label>
            <input id="price" name="price" inputMode="numeric" className="input" placeholder="85,000" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="variant">Colour / variant (optional)</label>
          <input id="variant" name="variant" className="input" maxLength={60} placeholder="Mustard velvet" />
        </div>
        <div>
          <label className="label" htmlFor="description">Short description (optional)</label>
          <textarea id="description" name="description" className="input min-h-24 py-2" maxLength={600} />
        </div>
        {cat.riskNote && <p className="rounded-xl bg-warn-soft p-3 text-sm">{cat.riskNote}</p>}
      </section>

      <section className="card space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">2. Real size</h2>
          <div className="flex rounded-xl border border-line p-1 text-sm" role="radiogroup" aria-label="Units">
            {(["cm", "in"] as Unit[]).map((u) => (
              <button key={u} type="button" role="radio" aria-checked={unit === u} onClick={() => setUnit(u)}
                className={`min-h-9 rounded-lg px-3 font-medium ${unit === u ? "bg-brand text-brand-ink" : "text-muted"}`}>
                {u}
              </button>
            ))}
          </div>
        </div>
        <p className="hint">Measure with a tape. This is what makes the product show at true size in the customer’s room.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {([["height", "Height", cat.height], ["width", "Width", cat.width], ["depth", "Depth", cat.depth]] as const).map(([key, label, guide]) => (
            <div key={key}>
              <label className="label" htmlFor={key}>{label} ({unit})</label>
              <input id={key} name={key} type="number" inputMode="decimal" step="0.1" min="0.5" max={unit === "cm" ? 1000 : 400} className="input" required />
              <p className="hint mt-1">{guide}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="text-lg font-semibold">3. Photos <span className="font-normal text-muted">({photoCount} of 4, at least 2)</span></h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {ANGLES.map((a) => {
            const p = photos[a.id];
            return (
              <div key={a.id} className="space-y-1">
                <label className={`relative flex aspect-[3/4] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed text-center ${p ? "border-transparent" : "border-line hover:border-brand/50"}`}>
                  {p ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.previewUrl} alt={`${a.label} photo`} className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <>
                      <span className="text-2xl text-muted">＋</span>
                      <span className="px-2 text-sm font-medium">{a.label}{a.required ? " *" : ""}</span>
                      <span className="px-2 text-xs text-muted">{a.tip}</span>
                    </>
                  )}
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => onPhoto(a.id, e.target.files?.[0])} />
                </label>
                {p && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{a.label}</span>
                    <button type="button" className="text-danger" onClick={() => setPhotos((prev) => { const next = { ...prev }; delete next[a.id]; return next; })}>Remove</button>
                  </div>
                )}
                {p?.warnings.map((w) => <p key={w} className="rounded-lg bg-warn-soft p-2 text-xs">{w} Tap the photo to retake.</p>)}
              </div>
            );
          })}
        </div>
      </section>

      {error && <p className="rounded-xl bg-[#fbeceb] p-3 text-sm text-danger" role="alert">{error}</p>}

      <div className="sticky bottom-0 -mx-5 border-t border-line bg-background/95 px-5 py-4 backdrop-blur">
        <button className="btn-primary w-full" disabled={busy}>
          {progress ?? (credits > 0 ? "Generate 3D model (uses 1 credit)" : "Save draft (buy credits to generate)")}
        </button>
        <p className="hint mt-2 text-center">You have {credits} credit{credits === 1 ? "" : "s"}. You’ll check the model before it goes live.</p>
      </div>
    </form>
  );
}
