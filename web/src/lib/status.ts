import type { ProductStatus } from "./db";

export const STATUS_LABEL: Record<ProductStatus, string> = {
  draft: "Draft",
  processing: "Processing",
  needs_review: "Needs review",
  live: "Live",
  hidden: "Hidden",
  rejected: "Rejected",
};
