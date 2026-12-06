import { currentVendor } from "@/lib/auth";
import { NewProductForm } from "./NewProductForm";

export default async function NewProductPage() {
  const vendor = (await currentVendor())!;
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold">New 3D listing</h1>
      <p className="hint mb-6 mt-1">Photos and real measurements in, a shareable 3D and AR link out.</p>
      <NewProductForm credits={vendor.credit_balance} />
    </div>
  );
}
