import { ANGLES } from "@/lib/categories";
import type { Photo } from "@/lib/db";
import { storage } from "@/lib/storage";

/** The vendor's uploaded photos with any quality warnings (owner/admin only). */
export function PhotoStrip({ photos, open = false }: { photos: Photo[]; open?: boolean }) {
  return (
    <details className="card p-5" open={open}>
      <summary className="cursor-pointer font-semibold">Photos sent to Tripo ({photos.length})</summary>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ANGLES.map((a) => {
          const p = photos.find((x) => x.angle === a.id);
          return (
            <figure key={a.id} className="space-y-1">
              <div className="aspect-[3/4] overflow-hidden rounded-xl bg-[#efece5]">
                {p && (
                  <a href={storage.publicUrl(p.cutout_path ?? p.storage_path)!} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={storage.publicUrl(p.cutout_path ?? p.storage_path)!}
                      alt={`${a.label} photo${p.cutout_path ? ", background removed" : ""}`}
                      className={`h-full w-full ${p.cutout_path ? "bg-white object-contain" : "object-cover"}`}
                    />
                  </a>
                )}
              </div>
              <figcaption className="text-xs">
                <span className="font-medium">{a.label}</span>
                {!p && <span className="text-muted"> · not taken</span>}
                {p?.width && <span className="text-muted"> · {p.width}×{p.height}</span>}
                {p?.cutout_path && (
                  <span className="block text-brand">
                    Background removed ·{" "}
                    <a className="underline" href={storage.publicUrl(p.storage_path)!} target="_blank" rel="noopener">original</a>
                  </span>
                )}
                {p?.quality_notes && <span className="block text-[#8a5a00]">{p.quality_notes}</span>}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </details>
  );
}
