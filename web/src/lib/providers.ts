import { falProvider } from "./fal";
import { generationProvider, type GenerationProvider } from "./tripo";

/** All 3D generation providers, by the name stored on each job. */
const PROVIDERS: Record<string, GenerationProvider> = { tripo: generationProvider, fal: falProvider };

export function getProvider(name: string | null | undefined): GenerationProvider {
  return PROVIDERS[name ?? "tripo"] ?? generationProvider;
}
