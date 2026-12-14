import { currentVendor } from "@/lib/auth";
import { NewProductForm } from "./NewProductForm";

export default async function NewProductPage() {
  const vendor = (await currentVendor())!;
  return (
    <div className="mx-auto max-w-3xl">
      <NewProductForm credits={vendor.credit_balance} />
    </div>
  );
}
