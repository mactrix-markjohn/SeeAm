import type { ProductStatus } from "@/lib/db";
import { STATUS_LABEL } from "@/lib/status";

const STYLES: Record<ProductStatus, string> = {
  draft: "bg-line/60 text-muted",
  processing: "bg-[#e6eefc] text-[#1d4ed8]",
  needs_review: "bg-warn-soft text-[#8a5a00]",
  live: "bg-brand-soft text-brand",
  rejected: "bg-[#fbeceb] text-danger",
};

export function StatusBadge({ status }: { status: ProductStatus }) {
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STYLES[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}
