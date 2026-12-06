import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { config } from "./config";

/**
 * One interface for 3D generation so another provider can be added later
 * (PRD: "Keep it behind one internal interface").
 */
export interface GenerationProvider {
  name: string;
  submitMultiview(
    views: { angle: string; data: Buffer; fileName: string }[],
    params?: Record<string, string | number | boolean>,
  ): Promise<{ taskId: string; model: string }>;
  getTask(taskId: string): Promise<TaskInfo>;
  /** Remaining provider credits (for the admin page and spend alerts). */
  getBalance(): Promise<{ balance: number; frozen: number }>;
}

export type TaskInfo = {
  status: "pending" | "success" | "failed";
  progress: number;
  error?: string;
  modelUrl?: string;
  previewUrl?: string;
  credits?: number;
};

export class ProviderError extends Error {
  constructor(
    message: string,
    /** "balance" = Tripo account out of credits; "policy" = content refused; "uncertain" = the task may exist anyway */
    public kind: "balance" | "policy" | "uncertain" | "other" = "other",
  ) {
    super(message);
  }
}

/** Local development fallback: the key saved by `tripo login`. Never used in production. */
function localTripoKey(): string {
  if (process.env.NODE_ENV === "production") return "";
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".tripo", "config.json"), "utf8"));
    return cfg.profiles?.[cfg.active_profile ?? "default"]?.api_key ?? "";
  } catch {
    return "";
  }
}

/** Tripo's v3 API, called directly (same endpoints the official tripo-cli uses). */
class TripoApiProvider implements GenerationProvider {
  name = "tripo";

  private key() {
    const k = config.tripoApiKey || localTripoKey();
    if (!k) throw new ProviderError("TRIPO_API_KEY is not set");
    return k;
  }

  private async call<T>(method: string, pathname: string, body?: BodyInit, json = true): Promise<T> {
    let res: Response;
    try {
      res = await fetch(config.tripoApiBase + pathname, {
        method,
        headers: { Authorization: `Bearer ${this.key()}`, ...(json && body ? { "Content-Type": "application/json" } : {}) },
        body,
        signal: AbortSignal.timeout(60_000),
      });
    } catch (err) {
      throw new ProviderError(`Tripo network error: ${(err as Error).message}`, method === "POST" ? "uncertain" : "other");
    }
    const env = (await res.json().catch(() => null)) as { code?: number; message?: string; data?: T } | null;
    if (!res.ok || !env || env.code !== 0) {
      const code = env?.code;
      const msg = `Tripo ${pathname} failed (HTTP ${res.status}${code ? `, code ${code}` : ""}): ${env?.message ?? "no details"}`;
      throw new ProviderError(msg, code === 2010 ? "balance" : res.status === 451 || /policy|banned/i.test(env?.message ?? "") ? "policy" : "other");
    }
    return env.data as T;
  }

  private async upload(data: Buffer, fileName: string): Promise<string> {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(data)], { type: "image/jpeg" }), fileName);
    const out = await this.call<{ file_token: string }>("POST", "/v3/files", form, false);
    return out.file_token;
  }

  async submitMultiview(
    views: { angle: string; data: Buffer; fileName: string }[],
    params: Record<string, string | number | boolean> = {},
  ) {
    const inputs = [];
    for (const v of views) inputs.push({ [v.angle]: await this.upload(v.data, v.fileName) });
    const defaults = {
      model: config.tripoModel,
      face_limit: config.tripoFaceLimit,
      pbr: false,
      ...(config.tripoTextureVersion ? { texture_version: config.tripoTextureVersion, delight: config.tripoDelight } : {}),
    };
    const payload = { ...defaults, ...params, inputs };
    const out = await this.call<{ task_id: string }>("POST", "/v3/generation/multiview-to-model", JSON.stringify(payload));
    if (!out?.task_id) throw new ProviderError("Tripo did not return a task id", "uncertain");
    return { taskId: out.task_id, model: String(payload.model) };
  }

  async getBalance() {
    const b = await this.call<{ balance: number; frozen?: number }>("GET", "/v3/account/balance");
    return { balance: Number(b.balance ?? 0), frozen: Number(b.frozen ?? 0) };
  }

  async getTask(taskId: string): Promise<TaskInfo> {
    const t = await this.call<{
      status: string;
      progress?: number;
      credits_consumed?: number;
      output?: Record<string, unknown>;
    }>("GET", `/v3/tasks/${encodeURIComponent(taskId)}`);
    const urlOf = (v: unknown) => (typeof v === "string" ? v : (v as { url?: string } | undefined)?.url);
    const out = t.output ?? {};
    if (t.status === "success") {
      return {
        status: "success",
        progress: 100,
        modelUrl: urlOf(out.pbr_model) ?? urlOf(out.model_url) ?? urlOf(out.model) ?? urlOf(out.base_model),
        previewUrl: urlOf(out.rendered_image_url) ?? urlOf(out.rendered_image),
        credits: t.credits_consumed,
      };
    }
    if (["failed", "banned", "expired", "cancelled"].includes(t.status)) {
      return { status: "failed", progress: 0, error: `Tripo task ${t.status}` };
    }
    return { status: "pending", progress: Number(t.progress ?? 0) };
  }
}

export const generationProvider: GenerationProvider = new TripoApiProvider();
