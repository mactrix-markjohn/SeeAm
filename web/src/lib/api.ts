import { currentVendor } from "./auth";
import { col, getById, type Product, type Vendor } from "./db";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireVendor(): Promise<Vendor> {
  const v = await currentVendor();
  if (!v) throw new HttpError(401, "Please log in");
  return v;
}

export async function ownProduct(vendor: Vendor, id: string): Promise<Product> {
  const p = await getById<Product>(col.products(), id);
  if (!p || (p.vendor_id !== vendor.id && !vendor.is_admin)) throw new HttpError(404, "Product not found");
  return p;
}

/** Wrap a route handler so thrown errors become JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 400;
      if (!(e instanceof HttpError)) console.error(e);
      return Response.json({ error: (e as Error).message }, { status });
    }
  };
}
