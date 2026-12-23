"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ANGLES, type AngleId } from "@/lib/categories";
import type { ProductStatus } from "@/lib/db";
import { preparePhoto, uploadWithRetry } from "@/lib/client-photo";

type Dim = "width" | "depth" | "height";
type Slot = { url: string | null; uploading: number | null; warnings: string[] };

export function RemakeForm({
  productId,
  name,
  status,
  remake,
  cost,
  credits,
  trial,
  size,
  photos,
  note,
}: {
  productId: string;
  name: string;
  status: ProductStatus;
  remake: boolean;
  cost: number;
  credits: number;
  trial: boolean;
  size: Record<Dim, number>;
  photos: Partial<Record<AngleId, string>>;
  note: string | null;
}) {
  const router = useRouter();
  const [slots, setSlots] = useState<Record<AngleId, Slot>>(
    () =>
      Object.fromEntries(ANGLES.map((a) => [a.id, { url: photos[a.id] ?? null, uploading: null, warnings: [] } satisfies Slot])) as unknown as Record<
        AngleId,
        Slot
      >,
  );
  const [dims, setDims] = useState<Record<Dim, string>>({
    width: String(size.width),
    depth: String(size.depth),
    height: String(size.height),
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const set = (a: AngleId, s: Partial<Slot>) => setSlots((prev) => ({ ...prev, [a]: { ...prev[a], ...s } }));
  const uploading = Object.values(slots).some((s) => s.uploading !== null);
  const count = Object.values(slots).filter((s) => s.url).length;
  const short = cost > credits;

  async function replace(angle: AngleId, file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const photo = await preparePhoto(file);
      set(angle, { url: photo.previewUrl, uploading: 0, warnings: photo.warnings });
      const res = await uploadWithRetry(
        `/api/products/${productId}/photos`,
        () => {
          const fd = new FormData();
          fd.set("angle", angle);
          fd.set("file", photo.blob, `${angle}.jpg`);
          return fd;
        },
        (p) => set(angle, { uploading: p }),
      );
      set(angle, { uploading: null, warnings: [...photo.warnings, ...(res.warnings ?? [])].filter((w, i, all) => all.indexOf(w) === i) });
    } catch (e) {
      set(angle, { url: photos[angle] ?? null, uploading: null, warnings: [] });
      setError((e as Error).message);
    }
  }

  async function remove(angle: AngleId) {
    setError(null);
    const res = await fetch(`/api/products/${productId}/photos?angle=${angle}`, { method: "DELETE" });
    if (res.ok) set(angle, { url: null, warnings: [] });
    else setError("Couldn’t remove that photo. Try again.");
  }

  async function submit() {
    setError(null);
    if (!slots.front.url) return setError("Add a photo of the front.");
    if (count < 2) return setError("Add at least one more side, so the 3D model has depth.");
    const values = { width_cm: Number(dims.width), depth_cm: Number(dims.depth), height_cm: Number(dims.height) };
    if (Object.values(values).some((v) => !(v > 0 && v <= 1000))) return setError("Enter the width, depth and height in cm.");
    try {
      if (values.width_cm !== size.width || values.depth_cm !== size.depth || values.height_cm !== size.height) {
        setBusy("Saving the size");
        const r = await fetch(`/api/products/${productId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Couldn’t save the size");
      }
      setBusy("Starting your 3D model");
      const g = await fetch(`/api/products/${productId}/generate`, {
        method: "POST",
      });
      if (!g.ok) throw new Error((await g.json().catch(() => ({}))).error ?? "Couldn’t start the 3D model");
      router.push(`/dashboard/products/${productId}`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-170px)] max-w-2xl flex-col">
      <Link href={`/dashboard/products/${productId}`} className="btn-quiet -ml-3 min-h-10 self-start">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="m15 6-6 6 6 6" />
        </svg>
        Back to the listing
      </Link>
      <h1 className="cond mt-2 text-[46px] sm:text-[56px]">{remake ? "Make the model again" : "New photos"}</h1>
      <p className="mt-3 text-[15.5px] text-ink-2">
        {name}. Replace any photo that’s dark, blurry or cut off, and check the size. Then we make a new model.
      </p>

      {note && (
        <div className="mt-5 rounded-[var(--r)] bg-warn-soft px-4 py-3 text-[14.5px]">
          <p className="font-semibold text-warn">Note from SeeAm</p>
          <p className="mt-1 whitespace-pre-line text-ink">{note}</p>
        </div>
      )}
      {status === "live" && (
        <p className="mt-5 rounded-[var(--r)] border border-line px-4 py-3 text-[14.5px] text-ink-2">
          While the new model is made and checked, buyers who open your link see that this product is being updated.
        </p>
      )}

      <h2 className="mt-8 text-[19px] font-semibold">Photos</h2>
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {ANGLES.map((a) => {
          const s = slots[a.id];
          return (
            <div key={a.id}>
              <label
                className={`relative flex aspect-[3/4] cursor-pointer flex-col justify-between overflow-clip rounded-[var(--r-panel)] border p-3 transition-colors focus-within:outline-2 focus-within:outline-brass ${
                  s.url ? "border-line" : "border-dashed border-line-strong bg-raised hover:border-brass"
                }`}
              >
                {s.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.url} alt={`${a.label} photo`} className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <span className="text-[13px] text-ink-3">{a.tip}</span>
                )}
                <span className="relative flex items-center justify-between gap-2">
                  <span className="tag bg-floor/85 text-ink">
                    {a.label}
                    {a.required && !s.url && <span className="text-brass">needed</span>}
                  </span>
                </span>
                {s.uploading !== null && (
                  <span className="absolute inset-x-0 bottom-0 h-1 bg-floor/60" role="progressbar" aria-label={`Uploading ${a.label}`} aria-valuenow={Math.round(s.uploading * 100)}>
                    <span className="block h-full bg-brass-fill transition-[width]" style={{ width: `${Math.max(6, s.uploading * 100)}%` }} />
                  </span>
                )}
                <input type="file" accept="image/*" className="sr-only" disabled={!!busy} onChange={(e) => replace(a.id, e.target.files?.[0])} />
              </label>
              <div className="mt-1 flex items-center justify-between gap-2 text-[14px]">
                <span className="text-ink-3">{s.uploading !== null ? "Uploading" : s.url ? "Tap to replace" : "Tap to add"}</span>
                {s.url && s.uploading === null && !a.required && (
                  <button type="button" className="min-h-9 font-medium text-ink-2 underline hover:text-ink" onClick={() => remove(a.id)} disabled={!!busy}>
                    Remove
                  </button>
                )}
              </div>
              {s.warnings.map((w) => (
                <p key={w} className="mt-1 rounded-[var(--r)] bg-warn-soft px-3 py-2 text-[13px] text-warn">
                  {w}
                </p>
              ))}
            </div>
          );
        })}
      </div>
      <Link href="/guide/photos" className="mt-3 self-start text-[14.5px] font-semibold text-brass underline">
        How to take photos that make a great model
      </Link>

      <h2 className="mt-8 text-[19px] font-semibold">Size in cm</h2>
      <div className="mt-3 grid grid-cols-3 gap-2.5">
        {(
          [
            ["width", "Width"],
            ["depth", "Depth"],
            ["height", "Height"],
          ] as const
        ).map(([d, label]) => (
          <div key={d}>
            <label className="mb-1 block text-[14px] text-ink-2" htmlFor={d}>
              {label}
            </label>
            <input
              id={d}
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0.5"
              max="1000"
              className="field figure text-[24px]"
              value={dims[d]}
              onChange={(e) => setDims((s) => ({ ...s, [d]: e.target.value }))}
            />
          </div>
        ))}
      </div>

      {error && (
        <p className="mt-5 rounded-[var(--r)] bg-bad-soft px-4 py-3 text-[14.5px] text-bad" role="alert">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 -mx-5 mt-auto border-t border-line bg-floor/95 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:-mx-6 sm:px-6">
        <div>
          {short ? (
            <Link href="/dashboard/credits" className="btn-brass w-full">
              {trial ? "You’ve used your free tries" : "Buy a credit to continue"}
            </Link>
          ) : (
            <button className="btn-brass w-full" onClick={submit} disabled={!!busy || uploading} aria-busy={!!busy}>
              {busy ?? (uploading ? "Waiting for photos to upload" : "Make the new model")}
            </button>
          )}
        </div>
        <p className="mt-2 text-center text-[14px] text-ink-3">
          {cost === 0 ? "This one is free." : trial ? `Uses 1 of your ${credits} free ${credits === 1 ? "try" : "tries"}.` : `Uses 1 of your ${credits} credits.`} You check the new model before buyers see it.
        </p>
      </div>
    </div>
  );
}
