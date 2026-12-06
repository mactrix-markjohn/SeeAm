import sharp from "sharp";
import { config } from "./config";
import { col, nowIso, type Photo } from "./db";
import { isFalConfigured, removeBackgroundFal } from "./fal";
import { storage } from "./storage";

export const backgroundRemovalEnabled = () => config.removeBackground && isFalConfigured();

/** Remove the background and put the product on plain white (what Tripo likes best). */
export async function makeCutout(jpeg: Buffer): Promise<{ jpeg: Buffer; coverage: number }> {
  const png = await removeBackgroundFal(jpeg);
  const { channels } = await sharp(png).stats();
  const alpha = channels[3];
  const coverage = alpha ? alpha.mean / 255 : 1;
  const white = await sharp(png).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();
  return { jpeg: white, coverage };
}

/** Make and store the cut-out for one photo. Failures keep the original photo in use. */
export async function addCutout(
  photo: Photo,
  vendorId: string,
  source?: Buffer,
): Promise<{ ok: boolean; warning?: string; error?: string }> {
  try {
    const { jpeg, coverage } = await makeCutout(source ?? (await storage.get(photo.storage_path)));
    const key = await storage.put(`photos/${vendorId}/${photo.product_id}/${photo.angle}-cutout-${Date.now()}.jpg`, jpeg);
    await col.photos().doc(photo.id).update({ cutout_path: key, cutout_coverage: coverage, created_at: photo.created_at ?? nowIso() });
    if (coverage < 0.03) {
      return { ok: true, warning: "The product looks very small in this photo. Move closer so it fills more of the frame." };
    }
    if (coverage > 0.9) {
      return { ok: true, warning: "We couldn't find a clear background. Use a plain wall or floor behind the product." };
    }
    return { ok: true };
  } catch (err) {
    console.error("[cutout] background removal failed", photo.id, err);
    return { ok: false, error: (err as Error).message };
  }
}
