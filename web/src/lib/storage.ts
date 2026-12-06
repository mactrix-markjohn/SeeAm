import { getStorage } from "firebase-admin/storage";
import type { Readable } from "node:stream";
import { config } from "./config";
import { firebaseApp } from "./db";

/**
 * Cloud Storage (the project's Firebase bucket, under STORAGE_PREFIX/).
 * Keys are relative paths like "models/<vendor>/<product>/<job>/model-x.glb".
 * Files are served by /files/[...path] with long cache headers, so the
 * App Hosting CDN caches them; vendor photos stay private.
 */

const bucket = () => getStorage(firebaseApp()).bucket(config.storageBucket);
const object = (key: string) => {
  if (key.includes("..") || key.startsWith("/")) throw new Error("Invalid storage key");
  return bucket().file(`${config.storagePrefix}/${key}`);
};

const CONTENT_TYPES: Record<string, string> = {
  glb: "model/gltf-binary",
  usdz: "model/vnd.usdz+zip",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function contentTypeFor(key: string): string {
  return CONTENT_TYPES[key.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
}

export const storage = {
  async put(key: string, data: Buffer | Uint8Array): Promise<string> {
    await object(key).save(Buffer.from(data), {
      resumable: false,
      contentType: contentTypeFor(key),
      metadata: { cacheControl: "public, max-age=31536000, immutable" },
    });
    return key;
  },
  async get(key: string): Promise<Buffer> {
    const [buf] = await object(key).download();
    return buf;
  },
  async exists(key: string): Promise<boolean> {
    const [ok] = await object(key).exists();
    return ok;
  },
  async stat(key: string): Promise<{ size: number } | null> {
    try {
      const [meta] = await object(key).getMetadata();
      return { size: Number(meta.size ?? 0) };
    } catch {
      return null;
    }
  },
  stream(key: string): Readable {
    return object(key).createReadStream();
  },
  publicUrl(key: string | null | undefined): string | null {
    if (!key) return null;
    return `/files/${key.split("/").map(encodeURIComponent).join("/")}`;
  },
};
