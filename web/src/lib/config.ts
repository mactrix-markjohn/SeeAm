import path from "node:path";

function env(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const config = {
  appUrl: env("APP_URL", "http://localhost:3000").replace(/\/$/, ""),
  dataDir: path.resolve(env("DATA_DIR", "./data")),

  /** Firebase / Google Cloud */
  firebaseProjectId: env("GOOGLE_CLOUD_PROJECT", env("FIREBASE_PROJECT_ID", "mactrix-xr-space")),
  firestoreDatabase: env("FIRESTORE_DATABASE", "seeam"),
  storageBucket: env("STORAGE_BUCKET", "mactrix-xr-space.firebasestorage.app"),
  /** All SeeAm files live under this folder in the shared bucket. */
  storagePrefix: env("STORAGE_PREFIX", "seeam"),
  /** Shared secret for /api/cron/tick (Cloud Scheduler). */
  cronSecret: env("CRON_SECRET"),
  sessionSecret: env("SESSION_SECRET", "dev-insecure-secret"),

  tripoApiKey: env("TRIPO_API_KEY"),
  /** fal.ai key: background removal + extra 3D models */
  falApiKey: env("FAL_KEY"),
  /** Remove photo backgrounds on upload (needs FAL_KEY). */
  removeBackground: env("REMOVE_BACKGROUND", "1") === "1",
  /** Meshes above this are simplified before compression (mobile budget). */
  maxFaces: Number(env("MAX_FACES", "120000")),
  /** Which compare variant new listings use (see variants.ts). */
  defaultVariant: env("DEFAULT_VARIANT", "h35-fal"),
  /** Used when the default needs fal and FAL_KEY is missing. */
  fallbackVariant: env("FALLBACK_VARIANT", "h31-delight"),
  tripoApiBase: env("TRIPO_API_BASE", "https://openapi.tripo3d.ai"),
  /** Wire model id. H3.1 = v3.1-20260211 (~30 credits). P2 = P2-20260801 (100–130). */
  tripoModel: env("TRIPO_MODEL", "v3.1-20260211"),
  tripoFaceLimit: Number(env("TRIPO_FACE_LIMIT", "20000")),
  /** Texture model v3.5 + delight removes shadows baked into vendor photos (same price). */
  tripoTextureVersion: env("TRIPO_TEXTURE_VERSION", "v3.5-20260815"),
  tripoDelight: env("TRIPO_DELIGHT", "1") === "1",
  /** Which way the front of a raw Tripo model faces. */
  tripoFrontAxis: env("TRIPO_FRONT_AXIS", "+x"),

  /** Test mode: "Continue as demo vendor" on the login page, for local work only. */
  demoMode: env("DEMO_MODE") === "1",
  paymentsProvider: env("PAYMENTS_PROVIDER", "dev") as "dev" | "flutterwave",
  flwSecretKey: env("FLW_SECRET_KEY").trim(),
  /** Optional: payments are also checked every minute, so the webhook only makes it faster. */
  flwWebhookHash: env("FLW_WEBHOOK_HASH"),
  flwApiUrl: (process.env.NODE_ENV !== "production" && env("FLW_API_URL")) || "https://api.flutterwave.com/v3",
  pricePerCreditNgn: Number(env("PRICE_PER_CREDIT_NGN", "2000")),

  adminPhones: env("ADMIN_PHONES")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  dailyGenerationCap: Number(env("DAILY_GENERATION_CAP", "10")),

  /** /join: the group people enter, and the Google Sheet their answers are copied to. */
  whatsappGroupUrl: env("WHATSAPP_GROUP_URL", "https://www.whatsapp.com/"),
  signupSheetId: env("SIGNUP_SHEET_ID"),

  /** Pipeline limits from the PRD */
  maxModelBytes: 5 * 1024 * 1024,
  targetModelBytes: 3 * 1024 * 1024,
  proportionTolerance: 0.15,
  /** The owner's own shop only. Sellers pay a credit to remake with new photos (see trial.ts). */
  freeRegenerations: 1,

  /** Free accounts (Google sign-in): models each vendor can make without paying. */
  freeTries: Number(env("FREE_TRIES", "2")),
  /** All free accounts together, whatever the balance. */
  freeTriesTotal: Number(env("FREE_TRIES_TOTAL", "100")),
  /** Free tries pause when the fal.ai balance drops under this. */
  trialReserveUsd: Number(env("TRIAL_RESERVE_USD", "2")),
  trialPhotoLimit: 40,

  /** Google sign-in through Firebase Auth. The web key is public by design. */
  firebaseWebKey: env("FIREBASE_WEB_KEY"),
  firebaseAuthDomain: env("FIREBASE_AUTH_DOMAIN", "mactrix-xr-space.firebaseapp.com"),
  authEmulator: process.env.NODE_ENV === "production" ? "" : env("FIREBASE_AUTH_EMULATOR_HOST"),
  /** Google accounts that open the owner's shop (the demo shop) as admin. */
  ownerEmails: env("OWNER_EMAILS").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean),
  /** Listings wait for an admin check after the vendor approves (off: they go live at once). */
  adminReview: env("ADMIN_REVIEW", "0") === "1",
  /** "Try another version": the other engines a vendor can try on the same photos, in order. */
  versionVariants: ["h31-fal", "h35-fal-original"],
  /** Extra versions per listing, included in the price. */
  /** The owner's own shop only. A seller's credit includes one (see trial.ts). */
  maxVersions: 2,
};
