import { ANGLES } from "@/lib/categories";
import type { Photo } from "@/lib/db";
import { storage } from "@/lib/storage";

/** The vendor's uploaded photos with any quality notes (owner/admin only). */
export function PhotoStrip({ photos, open = false }: { photos: Photo[]; open?: boolean }) {
  return (
    <details className="panel px-5 py-4" open={open}>
      <summary className="cursor-pointer font-semibold">Your photos ({photos.length})</summary>
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {ANGLES.map((a) => {
          const p = photos.find((x) => x.angle === a.id);
          const src = p ? storage.publicUrl(p.cutout_path ?? p.storage_path)! : null;
          return (
            <figure key={a.id}>
              <div className="aspect-[3/4] overflow-clip rounded-[var(--r)] bg-raised-2">
                {p && src && (
                  <a href={src} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`${a.label} photo${p.cutout_path ? ", background removed" : ""}`}
                      className={`h-full w-full ${p.cutout_path ? "bg-[#e9e7e1] object-contain" : "object-cover"}`}
                    />
                  </a>
                )}
              </div>
              <figcaption className="mt-1.5 text-[13px] leading-snug">
                <span className="font-medium">{a.label}</span>
                {!p && <span className="block text-ink-3">Not taken</span>}
                {p?.width && (
                  <span className="block text-ink-3">
                    {p.width} × {p.height} px
                  </span>
                )}
                {p?.cutout_path && (
                  <span className="block text-ink-2">
                    Background removed.{" "}
                    <a className="text-brass underline" href={storage.publicUrl(p.storage_path)!} target="_blank" rel="noopener">
                      Original
                    </a>
                  </span>
                )}
                {p?.quality_notes && <span className="block text-warn">{p.quality_notes}</span>}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </details>
  );
}
