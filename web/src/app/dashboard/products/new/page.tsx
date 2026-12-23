import { currentVendor } from "@/lib/auth";
import { NewProductForm } from "./NewProductForm";

export default async function NewProductPage({ searchParams }: PageProps<"/dashboard/products/new">) {
  const vendor = (await currentVendor())!;
  const type = (await searchParams).type;
  return (
    <div className="mx-auto max-w-3xl">
      <NewProductForm credits={vendor.credit_balance} trial={!!vendor.trial} initialCategory={typeof type === "string" ? type : undefined} />
    </div>
  );
}
