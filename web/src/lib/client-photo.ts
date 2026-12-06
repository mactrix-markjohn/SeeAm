/** Browser-side photo handling: shrink before upload (PU-5) and quick quality checks (PU-3). */

export type PreparedPhoto = {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  warnings: string[];
};

const MAX_EDGE = 2048;

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read photo"))), "image/jpeg", 0.85),
  );

  const warnings: string[] = [];
  if (Math.min(bitmap.width, bitmap.height) < 1024) {
    warnings.push("Low resolution. Use your main camera, not a screenshot.");
  }
  const { brightness, sharpness } = analyse(bitmap);
  if (brightness < 60) warnings.push("Too dark. Add light or move near a window.");
  if (sharpness < 6) warnings.push("Looks blurry. Hold still and tap the product to focus.");
  bitmap.close();

  return { blob, previewUrl: URL.createObjectURL(blob), width: w, height: h, warnings };
}

function analyse(bitmap: ImageBitmap) {
  const size = 256;
  const s = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(3, Math.round(bitmap.width * s));
  const h = Math.max(3, Math.round(bitmap.height * s));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const grey = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < w * h; i++) {
    const g = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    grey[i] = g;
    sum += g;
  }
  // Laplacian variance as a blur measure.
  let n = 0, mean = 0, m2 = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = grey[i - w] + grey[i + w] + grey[i - 1] + grey[i + 1] - 4 * grey[i];
      n++;
      const d = v - mean;
      mean += d / n;
      m2 += d * (v - mean);
    }
  }
  return { brightness: sum / (w * h), sharpness: Math.sqrt(m2 / Math.max(1, n)) };
}

/** Upload with progress and automatic retries. */
export function uploadWithRetry(
  url: string,
  form: () => FormData,
  onProgress: (fraction: number) => void,
  retries = 3,
): Promise<{ warnings?: string[] }> {
  const attempt = (left: number): Promise<{ warnings?: string[] }> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
      xhr.onload = () => {
        const body = safeJson(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(body);
        else if (xhr.status >= 500 && left > 0) setTimeout(() => attempt(left - 1).then(resolve, reject), 1500);
        else reject(new Error(body.error ?? `Upload failed (${xhr.status})`));
      };
      xhr.onerror = () => {
        if (left > 0) setTimeout(() => attempt(left - 1).then(resolve, reject), 2000 * (retries - left + 1));
        else reject(new Error("Network problem. Check your connection and try again."));
      };
      xhr.send(form());
    });
  return attempt(retries);
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}
