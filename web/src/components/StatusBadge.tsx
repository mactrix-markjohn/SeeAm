import type { ProductStatus } from "@/lib/db";
import { STATUS_LABEL } from "@/lib/status";

const TONE: Record<ProductStatus, string> = {
  draft: "bg-raised-2 text-ink-2",
  processing: "bg-info-soft text-info",
  needs_review: "bg-warn-soft text-warn",
  live: "bg-ok-soft text-ok",
  hidden: "bg-raised-2 text-ink-2",
  rejected: "bg-bad-soft text-bad",
};

export function StatusBadge({ status }: { status: ProductStatus }) {
  return <span className={`tag ${TONE[status]}`}>{STATUS_LABEL[status]}</span>;
}
