# SeeAm (web)

Phone photos + real measurements in, a true-to-size 3D/AR product link out.
Built from the SeeAm PRD (Dec 2026).

## Run locally

```bash
cd web
npm install
cp .env.example .env.local   # then set SESSION_SECRET
npm run emulators            # terminal 1: local Firestore + Storage (needs Java)
npm run dev                  # terminal 2: http://localhost:3000
```

- **Login:** with `DEMO_MODE=1`, "Continue as demo vendor" logs in without SMS as a demo shop with test credits and admin rights.
- **Tripo:** locally the key saved by `tripo login` is used; each real generation spends Tripo credits (H3.1 multiview is about 30).
- **Free pipeline test:** attach an already-finished Tripo task to a product:
  `npx tsx --env-file=.env.local scripts/attach-task.mts <productId> <tripoTaskId>`

## Deploy (Firebase App Hosting)

```bash
cd web
firebase deploy --only apphosting --project mactrix-xr-space
```

- Backend `seeam` in `europe-west4`, deployed from local source (`firebase.json`).
- Runtime settings in `apphosting.yaml`. Secrets live in Secret Manager: `seeam-session-secret`, `seeam-tripo-api-key`, `seeam-cron-secret`.
- Data: Firestore database `seeam` (europe-west4, server-only access). Files: the project bucket under `seeam/`.
- **Never** deploy storage rules from here: the bucket is shared with other apps.

## How it fits together

| Part | Where |
| --- | --- |
| Vendor app (login, profile, upload, review, credits) | `src/app/login`, `src/app/dashboard` |
| Admin review queue and totals | `src/app/admin` |
| Shopper product page (Model Viewer, AR, WhatsApp, Open Graph) | `src/app/p/[vendor]/[product]` |
| Storefront | `src/app/v/[vendor]` |
| Tripo API client (behind one provider interface) | `src/lib/tripo.ts` |
| Pipeline: submit on "Generate"; each status check advances the job | `src/lib/pipeline.ts`, `/api/products/[id]/status`, `/api/cron/tick` |
| Optimiser: face +Z, rescale to cm, floor at y=0, Draco, 1024 px textures, posters | `src/lib/optimize.ts` |
| Data (Firestore) and files (Cloud Storage) | `src/lib/db.ts`, `src/lib/storage.ts`, `src/app/files` |

### No background worker
App Hosting scales to zero, so nothing runs between requests. A job moves forward whenever
someone checks it: the vendor's product page polls every 5 s, the admin page advances open jobs,
and `/api/cron/tick` (header `x-cron-secret`) can be called by Cloud Scheduler every minute.

### Scale and orientation
glTF units are metres, Y up, front on +Z. Raw Tripo models face +X (`TRIPO_FRONT_AXIS`), so the
optimiser turns them first. If all three axes are within 15% of the entered size, each axis is
scaled exactly. Otherwise the model is scaled uniformly by **height** and flagged
`proportion_mismatch` for admin review. Admins can rotate a model 90° and re-run the optimiser.

### Posters
Tripo's preview is used first. The first time a vendor or admin opens the finished model, the
browser renders a front view from `<model-viewer>` and uploads it as the poster and WhatsApp card.

## Useful scripts

```bash
# Optimise any GLB to a given size (cm)
npx tsx scripts/optimise-file.mts in.glb out.glb <H> <W> <D>
```

## Not done yet / before the pilot
- Real multiview generation with real product photos (phase 0 spike)
- AR test on real Android phones and an iPhone
- Cloud Scheduler job calling `/api/cron/tick`; Termii and Flutterwave keys; turn `DEMO_MODE` off
- Pre-built USDZ for iOS (GN-7) if Model Viewer's automatic USDZ is not good enough
- Background removal before Tripo (PU-4)

## Planned after the MVP
- **Shopper marketplace (PRD module 9):** shopper accounts, browse and search storefronts, in-platform messaging with vendors, saved products. Today's storefront page (`/v/[vendor]`) and anonymous events are the starting point.
