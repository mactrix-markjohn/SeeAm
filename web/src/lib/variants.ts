/**
 * 3D settings to compare on the same photos (admin "Compare models").
 * Prices are list prices: Tripo credits are ~$0.01 each; fal prices are per generation.
 * `provider` picks the API (default Tripo direct); `use_cutouts: false` sends the
 * original photos instead of the background-removed ones.
 */
export type Variant = {
  key: string;
  label: string;
  note: string;
  /** Human-readable price shown before running */
  price: string;
  estUsd: number | null;
  params: Record<string, string | number | boolean>;
};

const V35 = { texture_version: "v3.5-20260815", delight: true };

export const VARIANTS: Variant[] = [
  {
    key: "h31-delight",
    label: "H3.1 + lighting removal",
    note: "Tripo H3.1 with the newer texture model, which removes shadows baked into the photos. Uses background-removed photos when available.",
    price: "~30 Tripo credits",
    estUsd: 0.3,
    params: { model: "v3.1-20260211", ...V35 },
  },
  {
    key: "h31-original",
    label: "H3.1 + lighting removal, original photos",
    note: "Same as the default but sends the photos with their backgrounds, to measure what background removal changes.",
    price: "~30 Tripo credits",
    estUsd: 0.3,
    params: { model: "v3.1-20260211", ...V35, use_cutouts: false },
  },
  {
    key: "h35-delight",
    label: "Tripo H3.5 (newest, preview)",
    note: "Tripo's newer H3.5 model with lighting removal.",
    price: "~40 Tripo credits",
    estUsd: 0.4,
    params: { model: "v3.5-20261108", ...V35 },
  },
  {
    key: "h35-fal",
    label: "Tripo H3.5 via fal (default)",
    note: "The default for new listings: Tripo H3.5 billed through fal.ai. Kept the true colours and shape best in vendor tests.",
    price: "$0.65 on fal",
    estUsd: 0.65,
    // fal's Tripo endpoint takes image_urls in [front, left, back, right] order.
    // Same quality as Tripo's own site (detailed mesh, detailed texture, PBR);
    // the optimiser then trims it to the phone budget.
    params: {
      provider: "fal",
      fal_model: "tripo3d/h3.5/multiview-to-3d",
      texture: true,
      pbr: true,
      geometry_quality: "detailed",
      texture_quality: "detailed",
      face_limit: 300000,
    },
  },
  {
    key: "h35-fal-original",
    label: "Tripo H3.5 via fal, original photos",
    note: "The default model, but sent the photos with their backgrounds, to measure what background removal changes.",
    price: "$0.65 on fal",
    estUsd: 0.65,
    params: {
      provider: "fal",
      use_cutouts: false,
      fal_model: "tripo3d/h3.5/multiview-to-3d",
      texture: true,
      pbr: true,
      geometry_quality: "detailed",
      texture_quality: "detailed",
      face_limit: 300000,
    },
  },
  {
    key: "h31-ultra",
    label: "H3.1 Ultra",
    note: "Detailed geometry and detailed textures, with lighting removal.",
    price: "~60 Tripo credits",
    estUsd: 0.6,
    params: { model: "v3.1-20260211", ...V35, texture_quality: "detailed", geometry_quality: "detailed" },
  },
  {
    key: "p2",
    label: "Tripo P2",
    note: "Tripo's P2 model, with lighting removal.",
    price: "~110 Tripo credits",
    estUsd: 1.1,
    params: { model: "P2-20260801", ...V35 },
  },
  {
    key: "rodin",
    label: "Hyper3D Rodin Gen-2.5",
    note: "The engine behind \"Try another version\": High tier with HD textures, via fal.ai.",
    price: "$0.40 on fal",
    estUsd: 0.4,
    params: {
      provider: "fal",
      fal_model: "fal-ai/hyper3d/rodin/v2.5",
      geometry_file_format: "glb",
      material: "PBR",
      // Tested on real photos: lighting removal washes out colours and garbles
      // print, and Extreme-High mixes up the views. All tiers cost the same.
      tier: "Gen-2.5-High",
      texture_mode: "high",
      hd_texture: true,
      texture_delight: false,
    },
  },
  {
    key: "h31-fal",
    label: "Tripo H3.1 via fal",
    note: "Tripo's previous model, same photos, billed through fal.ai.",
    price: "$0.40 on fal",
    // Detailed texture is $0.40; detailed geometry would add $0.20.
    estUsd: 0.4,
    params: {
      provider: "fal",
      fal_model: "tripo3d/h3.1/multiview-to-3d",
      texture: true,
      pbr: true,
      texture_quality: "detailed",
      face_limit: 300000,
    },
  },
  {
    key: "p1",
    label: "Tripo P1 (low poly)",
    note: "Lower-cost low-poly model.",
    price: "~50 Tripo credits",
    estUsd: 0.5,
    params: { model: "P1-20260311", ...V35 },
  },
];

export const variantByKey = (k: string) => VARIANTS.find((v) => v.key === k);

/** The setting new listings use: the configured default, or the fallback if fal isn't set up. */
export function listingVariant(defaultKey: string, fallbackKey: string, falReady: boolean): Variant {
  const preferred = variantByKey(defaultKey);
  if (preferred && (preferred.params.provider !== "fal" || falReady)) return preferred;
  return variantByKey(fallbackKey) ?? VARIANTS[0];
}
