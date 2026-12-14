# SeeAm: next steps

Last updated 14 Dec 2026. Live test app: https://seeam--mactrix-xr-space.europe-west4.hosted.app

## In progress

- **Full redesign** of every screen with a product-first identity (3D model as hero, exact measurements as the signature), using the design skills in `Personal Projects/Claude Design Tools`.

## Needed from the owner

| Item | What to provide | Where |
| --- | --- | --- |
| SMS login | Termii account, API key and an approved sender ID (approval can take a few days, so start early) | termii.com. Store the key with `firebase apphosting:secrets:set` (paste it once, at the hidden prompt). |
| Payments | Flutterwave business account: secret key, plus a webhook "secret hash" you choose. Test-mode keys are fine to start. | Flutterwave dashboard → Settings → API Keys and Webhooks |
| Domain | The subdomain to use (e.g. `seeam.mactrixxr.space`). The connection is started in Firebase, then 2–3 DNS records are added. | Namecheap → Domain List → mactrixxr.space → Advanced DNS |
| Phone testing | An Android phone (Chrome) and an iPhone (Safari), about 15 minutes: open a listing, tap "View in your space", screenshot anything odd | Phones |
| Real admin number | WhatsApp or phone number to become admin once demo login is off | Tell Claude |
| Budget | Top up fal (about $7 left) before a pilot; optionally top up Tripo for comparisons | fal.ai → Billing |

## Decisions for the owner

- When to switch demo login off. Recommended: keep it on until SMS and payments work.
- Whether the GitHub repo stays public or goes private.

## Can be done without the owner

- Photo guidance in the upload screen (front = long side, phone at product height, plain contrasting background). Being folded into the redesign.
- Scheduled job (Cloud Scheduler → `/api/cron/tick`) so generations finish when nobody has the page open.
