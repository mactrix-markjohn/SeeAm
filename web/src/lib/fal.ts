import { config } from "./config";
import { ProviderError, type GenerationProvider, type TaskInfo } from "./tripo";

/**
 * fal.ai: pay-per-use GPU models. Used for background removal (BiRefNet)
 * and as a second 3D provider (Hyper3D Rodin, Hunyuan3D) for comparisons.
 * Queue API: POST queue.fal.run/<model>, then poll status_url / response_url.
 */

function key() {
  if (!config.falApiKey) throw new ProviderError("FAL_KEY is not set");
  return config.falApiKey;
}

async function falFetch<T>(url: string, init: RequestInit = {}, timeoutMs = 60_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { Authorization: `Key ${key()}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new ProviderError(`fal network error: ${(err as Error).message}`, init.method === "POST" ? "uncertain" : "other");
  }
  const body = (await res.json().catch(() => null)) as T & { detail?: unknown };
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : JSON.stringify(body?.detail ?? body ?? {});
    throw new ProviderError(`fal ${res.status}: ${detail.slice(0, 300)}`, res.status === 402 || res.status === 403 ? "balance" : "other");
  }
  return body;
}

let balanceCache: { at: number; usd: number | null } | undefined;

/** What is left on the fal.ai account, or null when it can't be read. Kept for 30 seconds. */
export async function falBalanceUsd(): Promise<number | null> {
  if (!config.falApiKey) return null;
  if (balanceCache && Date.now() - balanceCache.at < 30_000) return balanceCache.usd;
  let usd: number | null = null;
  try {
    const n = Number(await falFetch<unknown>("https://rest.alpha.fal.ai/billing/user_balance", {}, 8_000));
    usd = Number.isFinite(n) ? n : null;
  } catch (e) {
    console.error("[fal] balance check failed:", (e as Error).message);
  }
  balanceCache = { at: Date.now(), usd };
  return usd;
}

export const isFalConfigured = () => Boolean(config.falApiKey);

/** Images go to fal as data URIs (our photos are private, so no public URLs). */
export function dataUri(buf: Buffer, mime = "image/jpeg") {
  return `data:${mime};base64,${buf.toString("base64")}`;
}

/** Run a fast model synchronously (fal.run) and return its output. */
export async function falRun<T>(model: string, input: Record<string, unknown>, timeoutMs = 90_000): Promise<T> {
  return falFetch<T>(`https://fal.run/${model}`, { method: "POST", body: JSON.stringify(input) }, timeoutMs);
}

type Submitted = { request_id: string; status_url: string; response_url: string };

/* ---------------- background removal ---------------- */

type ImageFile = { url: string; content_type?: string; width?: number; height?: number };

/** PU-4: BiRefNet background removal. Returns a PNG with transparency. */
export async function removeBackgroundFal(jpeg: Buffer): Promise<Buffer> {
  const out = await falRun<{ image: ImageFile }>("fal-ai/birefnet/v2", {
    image_url: dataUri(jpeg),
    // "Heavy" at 1024 px ate ornate gold frames photographed on pale tiles.
    // "Dynamic" kept every edge of the same photos.
    model: "General Use (Dynamic)",
    operating_resolution: "2304x2304",
    output_format: "png",
    refine_foreground: true,
  });
  if (!out?.image?.url) throw new ProviderError("fal background removal returned no image");
  const res = await fetch(out.image.url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new ProviderError(`Could not download cut-out: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/* ---------------- 3D generation ---------------- */

type View = { angle: string; data: Buffer; fileName: string };

/** Build the model-specific input from our labelled views. */
function buildInput(model: string, views: View[], params: Record<string, unknown>) {
  const byAngle = Object.fromEntries(views.map((v) => [v.angle, dataUri(v.data)]));
  const ordered = ["front", "left", "back", "right"].filter((a) => byAngle[a]).map((a) => byAngle[a]);
  if (model.startsWith("fal-ai/hunyuan-3d")) {
    return {
      input_image_url: byAngle.front,
      ...(byAngle.back ? { back_image_url: byAngle.back } : {}),
      ...(byAngle.left ? { left_image_url: byAngle.left } : {}),
      ...(byAngle.right ? { right_image_url: byAngle.right } : {}),
      ...params,
    };
  }
  // Rodin and other multi-image endpoints: a list, front first.
  return { image_urls: ordered, ...params };
}

class FalProvider implements GenerationProvider {
  name = "fal";

  async submitMultiview(views: View[], params: Record<string, string | number | boolean> = {}) {
    const { fal_model, ...rest } = params as Record<string, unknown>;
    const model = String(fal_model ?? "");
    if (!model) throw new ProviderError("No fal model given");
    const sub = await falFetch<Submitted>(`https://queue.fal.run/${model}`, {
      method: "POST",
      body: JSON.stringify(buildInput(model, views, rest)),
    });
    if (!sub?.status_url || !sub?.response_url) throw new ProviderError("fal returned no request id", "uncertain");
    // The task id carries the URLs fal told us to poll.
    return { taskId: JSON.stringify({ s: sub.status_url, r: sub.response_url, m: model }), model };
  }

  async getTask(taskId: string): Promise<TaskInfo> {
    const t = JSON.parse(taskId) as { s: string; r: string; m: string };
    const st = await falFetch<{ status: string; error?: string }>(t.s, { method: "GET" });
    if (st.status === "IN_QUEUE") return { status: "pending", progress: 5 };
    if (st.status === "IN_PROGRESS") return { status: "pending", progress: 50 };
    if (st.status !== "COMPLETED") return { status: "pending", progress: 0 };
    if (st.error) return { status: "failed", progress: 0, error: `fal: ${st.error}` };
    const out = await falFetch<Record<string, unknown>>(t.r, { method: "GET" });
    const url = (v: unknown) => (v as { url?: string } | undefined)?.url;
    const modelUrl =
      url(out.model_mesh) ?? url(out.model_glb) ?? url((out.model_urls as Record<string, unknown> | undefined)?.glb);
    if (!modelUrl) return { status: "failed", progress: 0, error: "fal result has no model file" };
    return { status: "success", progress: 100, modelUrl, previewUrl: url(out.rendered_image) ?? url(out.thumbnail) };
  }

  async getBalance() {
    return { balance: NaN, frozen: 0 };
  }
}

export const falProvider: GenerationProvider = new FalProvider();
