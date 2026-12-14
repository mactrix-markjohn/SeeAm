import { notFound } from "next/navigation";
import { currentVendor } from "@/lib/auth";
import { config } from "@/lib/config";
import { productDetail } from "@/lib/queries";
import { storage } from "@/lib/storage";
import { RemakeForm } from "./RemakeForm";

export default async function RemakePage({ params }: PageProps<"/dashboard/products/[id]/photos">) {
  const vendor = (await currentVendor())!;
  const { id } = await params;
  const detail = await productDetail(id);
  if (!detail || (detail.product.vendor_id !== vendor.id && !vendor.is_admin)) notFound();
  const { product, photos } = detail;

  // Same rules as startGeneration: a first model costs a credit, a reshoot after review is free,
  // a remake is free while free remakes are left.
  const remake = product.status !== "draft";
  const freeLeft = Math.max(0, config.freeRegenerations - product.regenerations_used);
  const cost = product.credit_state === "none" || product.credit_state === "refunded" ? 1 : remake ? (freeLeft > 0 ? 0 : 1) : 0;

  return (
    <RemakeForm
      productId={product.id}
      name={product.name}
      status={product.status}
      remake={remake}
      cost={cost}
      credits={vendor.credit_balance}
      size={{ width: product.width_cm, depth: product.depth_cm, height: product.height_cm }}
      photos={Object.fromEntries(photos.map((p) => [p.angle, storage.publicUrl(p.storage_path)!]))}
      note={product.status === "draft" ? product.reject_reason : null}
    />
  );
}
