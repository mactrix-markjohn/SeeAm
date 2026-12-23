# SeeAm: system specification and screen plan

Draft 1, 14 Dec 2026. Builds on the [Product Requirements Document](SeeAm%20Product%20Requirements%20Document.md) (the PRD). Requirement IDs such as VA-1 and SP-4 refer to it.

This document covers two things:

1. **The system:** what SeeAm is made of, how a listing moves through it, the data it keeps, its rules, and the limits it must meet.
2. **Every screen and page:** what each one is for, what it shows, its states, and whether it exists today.

Status labels used throughout:

| Label | Meaning |
| --- | --- |
| **Built** | Exists and is redesigned in the Showroom style |
| **MVP** | Must exist before the pilot with real vendors |
| **Next** | After the pilot starts (PRD P1) |
| **Later** | Marketplace and beyond (PRD P2, module 9, TryAm) |

---

## Part 1. The system

### 1.1 What SeeAm does

A vendor photographs a product and enters its real size. SeeAm turns the photos into a 3D model and scales it to exactly that size. The vendor gets one link. A shopper opens the link on their phone, turns the product around in 3D, places it in their own room at real size, and messages the seller on WhatsApp. Sales, payment and delivery stay between shopper and vendor.

### 1.2 Who uses it

| Role | How they sign in | What they do |
| --- | --- | --- |
| **Shopper** | No account (MVP). Phone code later (MK-1) | Opens product links, views in 3D and in the room, chats with the seller |
| **Vendor** | Phone number and 6-digit code | Creates listings, checks models, shares links, buys credits, sees activity |
| **Vendor staff** (Later) | Own phone login, linked to a shop | Same as vendor, without billing (VA-4) |
| **Admin** | Same login; phone number listed as admin | Reviews models, compares 3D providers, handles refunds and support, watches costs |

### 1.3 How it is built

| Layer | What is used | Notes |
| --- | --- | --- |
| Web app | Next.js 16 (App Router), React 19, Tailwind 4 | One app for shoppers, vendors and admin. Server-rendered so WhatsApp and Instagram read link previews |
| Hosting | Firebase App Hosting, backend `seeam`, europe-west4 | Deployed from source. Custom domain still to be connected |
| Database | Firestore, named database `seeam` | Only the server reads and writes; client access is closed by rules |
| Files | Cloud Storage, bucket folder `seeam/` | Photos, cut-outs, raw and final models, posters, share cards, logos. Served through `/files/...` with long cache headers and versioned names |
| Secrets | Google Secret Manager | Session secret, Tripo key, fal key, cron secret. Termii and Flutterwave to be added |
| 3D viewer | Google `<model-viewer>` | 3D on any phone; room view through Scene Viewer or WebXR on Android and Quick Look on iPhone |
| Background removal | fal.ai BiRefNet v2 (Dynamic, 2304 px) | Runs on upload (PU-4) |
| 3D generation | Tripo H3.5 through fal.ai (default, about $0.65 a model) | "Try another version": Hyper3D Rodin Gen-2.5 High with HD textures ($0.40). Both sit behind one provider interface |
| Optimiser | gltf-transform, sharp, meshopt, Draco | Turns, scales, simplifies and compresses the model; makes the poster and the share card |
| SMS login | Termii (MVP, not yet connected) | Demo login stands in until then |
| Payments | Flutterwave (MVP, not yet connected) | Test mode adds credits without payment until then |
| Scheduled work | Cloud Scheduler calling `/api/cron/tick` (MVP, not yet set up) | Finishes generation jobs when nobody has the page open |

### 1.4 How a listing moves through the system

```
Vendor                         SeeAm                                 Shopper
------                         -----                                 -------
Photos (2-4) ─────────────►  checks photo quality
                              removes backgrounds (fal BiRefNet)
Real size (W, D, H) ───────►  saves draft
"Make the 3D model" ───────►  reserves 1 credit
                              sends photos to Tripo (or Rodin)
                              polls until the model is ready
                              stores the raw model at once
                              turns it to face forward
                              scales it to the entered size
                              simplifies and compresses it
                              flags size or shape problems
Checks it in 3D and room ◄──  "Needs review"
Approves ──────────────────►  admin check (during the pilot)
                              goes live, credit is used
Shares link on WhatsApp ───────────────────────────────────────►  opens link
                              records views and taps           ◄──  turns it, places it in room
Gets a WhatsApp message  ◄─────────────────────────────────────── taps "Chat with the seller"
```

### 1.5 Listing states

| State | Meaning | Moves to |
| --- | --- | --- |
| **Draft** | Details and photos saved, no model yet (or sent back for new photos) | Processing, or deleted |
| **Processing** | The 3D model is being made and optimised | Needs review, or Draft if generation fails (credit kept for a free retry) |
| **Needs review** | Model ready. Waiting for the vendor's approval and, during the pilot, the admin's | Live, Draft (new photos), Rejected, or Processing (made again) |
| **Live** | Public link works and appears on the shop page | Hidden (vendor), Processing (vendor remakes it), Needs review (admin unpublishes) |
| **Hidden** | Taken offline by the vendor. The link shows an "isn’t available" page with the shop’s other products | Live (vendor shows it again) |
| **Rejected** | Can't be made into a good model | Final. Credit refunded when the cause wasn't the vendor's |

**Generation job states:** queued, submitted, generating, optimising, done, failed. A lease stops two requests from optimising the same job at once.

**Credit states on a listing:** none, reserved (on "Make the 3D model"), used (on going live), refunded (on rejection with refund).

### 1.6 Data it keeps

| Collection | Key fields | Notes |
| --- | --- | --- |
| **vendors** | phone, WhatsApp number, shop name, slug, logo, city, Instagram, website, email, credit balance, admin flag | Slug never changes once set, so shared links keep working |
| **products** | vendor, name, slug, category, price, description, colour, width/depth/height in cm, status, approvals, reject reason, current job, remakes used, credit state, extra turn | |
| **photos** | product, angle (front, left, back, right), original file, cut-out file, size, quality notes | |
| **jobs** | product, kind (listing or experiment), provider and model, settings, task id, status, progress, raw model, final model, poster, file size, faces, scale report, flags, cost, error | Experiments are admin model comparisons and never touch credits |
| **credit ledger** | vendor, change, reason, product | Every credit movement, for support and audits |
| **payments** | vendor, reference, credits, amount, status | |
| **stats** | product, day, views, 3D turns, room views, WhatsApp taps | Counted per day, with no shopper identity |
| **login codes** | phone, hashed code, expiry, attempts | |
| *Later:* shoppers, conversations, messages, saved items, follows, reports | | Module 9 |

### 1.7 Business rules

| Rule | Value |
| --- | --- |
| Price | ₦2,000 for 1 listing, ₦9,500 for 5, ₦37,000 for 20 |
| Photos per listing | 2 to 4; front is required |
| Size | Width, depth and height required before generation; cm or inches |
| Extras | A paid credit includes 1 second version from the same photos; remakes with new photos cost 1 credit |
| Platform failures | Always free to retry; the credit stays reserved |
| Daily cap | 10 generations per vendor per day (admin comparisons don't count) |
| Size accuracy | The model is scaled from one side, chosen by category (the longest for Other), and the other sides follow in proportion, never stretched. A side over 15% away from the entered number shows the vendor a note |
| Model limits | Under 5 MB (aim 2 to 3 MB); simplified above 60,000 faces |
| Review | Every model is checked by an admin during the pilot (RV-2); later optional per trusted vendor (RV-4) |
| Room view | Fixed scale; shoppers can't resize the product (DM-6) |

### 1.8 Server endpoints

| Endpoint | Who | Does |
| --- | --- | --- |
| `POST /api/products` | Vendor | Creates a draft |
| `DELETE /api/products/[id]` | Vendor | Deletes a draft |
| `PATCH /api/products/[id]` | Vendor | Corrects the size before a remake |
| `POST /api/products/[id]/visibility` | Vendor | Hides a live listing or shows a hidden one |
| `POST /api/products/[id]/photos` | Vendor | Uploads a photo with retries; checks quality; removes the background |
| `POST /api/products/[id]/generate` | Vendor | Reserves a credit and starts a model (or a remake) |
| `POST /api/products/[id]/status` | Vendor | Moves the job forward and reports progress |
| `POST /api/products/[id]/approve` | Vendor | Vendor approval |
| `POST /api/products/[id]/poster` | Vendor | Saves the poster rendered in the browser |
| `POST /api/events` | Anyone | Records a view, 3D turn, room view or WhatsApp tap |
| `POST /api/payments/flutterwave/webhook` | Flutterwave | Adds credits after a verified payment |
| `GET /api/payments/flutterwave/callback` | Vendor | Return from checkout |
| `POST /api/cron/tick` | Scheduler | Moves unattended jobs forward |
| `POST /api/admin/compare/[id]/status` | Admin | Moves comparison jobs forward |
| `GET /files/...` | Anyone | Serves stored files with cache headers |

Listing details (V13) and shop setup (V1, V2) save through server actions on their pages. Still to add for the MVP: resending a login code (P4). Receipt download comes next (V19).

### 1.9 Quality targets

| Area | Target |
| --- | --- |
| Shopper page weight | Under 500 KB before the model loads; poster first, model after |
| Load time on 4G | Poster under 3 seconds; model ready under 8 seconds |
| Slow data | No automatic model download on 3G or Data Saver; a "Turn in 3D" button shows the size in MB |
| Phones without room view | 3D still works, with a short note; never an error |
| In-app browsers | WhatsApp and Instagram tested; "Open in Chrome" offered when the room view is blocked |
| Uptime | 99.5% for product pages |
| Accessibility | Touch targets at least 44 px, visible focus, alt text on models, reduced-motion support, good contrast on the dark theme |
| Privacy | Nigeria Data Protection Act 2023: keep only needed vendor data, anonymous shopper counts, camera never leaves the phone |
| Security | HTTPS, server-only database access, signed session cookie, verified payment webhooks, rate limits on login codes and generation |
| Cost control | Cost recorded per job; admin sees provider balances; daily cap per vendor |

### 1.10 Design system: Showroom

| Element | Rule |
| --- | --- |
| Floor | `#121317` background, raised panels `#1a1c22`, lines `#2c2f37` |
| Text | Warm white `#f2f0ea`, secondary `#a6a49d` |
| Accent | Brass `#e2b25a`, used only for the main action on a screen, prices and measurements in focus |
| Type | Archivo; condensed and heavy for headings and figures, normal width for body text |
| Signature | The product on a spotlit floor, with a brass measuring rule showing its real width |
| Buttons | Brass (main action), outline (second action), quiet text (back, cancel) |
| Status labels | Processing in blue, Needs review in amber, Live in green, Rejected in red, Draft in grey |
| Motion | Short fades only; respects reduced motion |
| Never | Cultural pattern motifs, eyebrow labels, arrows in button text |

---

## Part 2. Every screen and page

Routes are written as they appear in the address bar. 65 screens in total: 30 built, 14 for the MVP, 7 next and 14 later.

### 2.1 Shopper (public, no login)

| # | Screen | Route | Status | Purpose and contents | States to design |
| --- | --- | --- | --- | --- | --- |
| S1 | **Product page** | `/p/[shop]/[product]` | Built | The heart of SeeAm. Shop name, spotlit 3D model with the brass rule, name, price, width/depth/height, "See it in your room", "Chat with the seller", description, shop card, share | Poster only (slow data), loading 3D, 3D ready, no room view on this phone, room view blocked in an in-app browser, room view failed, product no longer live |
| S2 | **Room view how-to** | sheet on S1 | Built | Three steps before the camera opens (SP-8). Shown once per phone | |
| S3 | **Room view** | phone's own AR | Built | Scene Viewer, WebXR or Quick Look at fixed scale. Not a page we design, but we test it | |
| S4 | **Shop page** | `/v/[shop]` | Built | Shop name, city, WhatsApp and Instagram, all live products with poster, price and size | No products yet, shop not found |
| S5 | **Link preview card** | image for WhatsApp, Instagram, X | Built | 1200 × 630 card: product on the spotlit floor. Title shows name and price; description shows size and shop | Missing poster |
| S6 | **Product not available** | `/p/...` when not live | Built | Says the product isn't available, shows the shop's other live products and a WhatsApp button | |
| S7 | **Page not found** | any wrong address | MVP | Showroom-style 404 with a link to the home page | |
| S8 | **Something went wrong** | error page | MVP | Friendly error with a retry button | |
| S9 | **Embed viewer** | `/embed/[shop]/[product]` | Later | Minimal 3D and room view for vendors' own websites (SP-9) | |
| S10 | **Printable QR sheet** | `/p/[shop]/[product]/print` | Next | A4 sheet with product photo, QR code, name, price, size and "Scan to see it in your room", for the vendor's shop floor | |

### 2.2 Public site and account access

| # | Screen | Route | Status | Purpose and contents | States to design |
| --- | --- | --- | --- | --- | --- |
| P1 | **Home (for sellers)** | `/` | Built | Headline, spotlit product with brass rule, how it works in 4 steps, ₦2,000 price panel, "Create a 3D listing", example shop | Logged in (shows dashboard link) |
| P2 | **Log in: phone number** | `/login` | Built | Phone field, "Send code", demo-shop button in test mode | Invalid number, too many attempts, SMS provider down |
| P3 | **Log in: enter code** | `/login` (step 2) | Built | 6-digit code, autofill from SMS | Wrong code, expired code |
| P4 | **Resend code** | part of P3 | MVP | Countdown, then "Send a new code" and "Change number" | |
| P5 | **Pricing** | `/pricing` | MVP | The three bundles, what one credit covers, the free-remake rule, refund rule, payment methods | |
| P6 | **How to photograph a product** | `/guide/photos` | Built | The photo guide on its own page, with picture examples of good and bad photos per category. Linked from the upload step and from admin "new photos" notes | |
| P7 | **Help and questions** | `/help` | MVP | Common questions: room view on my phone, wrong size, model looks wrong, payments, refunds, contacting support on WhatsApp | |
| P8 | **Terms of use** | `/terms` | MVP | Needed before taking payments | |
| P9 | **Privacy policy** | `/privacy` | MVP | Required by the Nigeria Data Protection Act; what is stored and why | |
| P10 | **Example gallery** | `/examples` | Next | A few finished listings across categories, for vendors deciding to sign up | |

### 2.3 Vendor: first-time setup

| # | Screen | Route | Status | Purpose and contents | States to design |
| --- | --- | --- | --- | --- | --- |
| V1 | **Welcome and shop setup** | `/welcome` | Built | Straight after the first login: shop name, WhatsApp number (pre-filled from login phone), city. Two fields at most per step | Name taken (slug gets a number) |
| V2 | **Shop logo** | `/welcome?step=logo` | Built | Optional logo upload with preview, or skip | |
| V3 | **First listing prompt** | `/welcome?step=start` | Built | What you need (2 to 4 photos, a tape measure), then "Start a listing" or "Look around first" | |

### 2.4 Vendor: everyday work

| # | Screen | Route | Status | Purpose and contents | States to design |
| --- | --- | --- | --- | --- | --- |
| V4 | **Your products** | `/dashboard` | Built | Header with credits and avatar, tabs, totals (views, room views, WhatsApp chats), "New listing", product grid with status | No products, profile unfinished, filter by status (MVP) |
| V5 | **New listing: photos** | `/dashboard/products/new` | Built | Four angle slots (front required), camera-friendly upload, quality warnings, photo tips | Photo unreadable, low quality, uploading |
| V6 | **New listing: size** | same, step 2 | Built | Category, cm or inches, width/depth/height with ± buttons and what each one means for the category, warnings for hard materials | Missing or impossible values |
| V7 | **New listing: details** | same, step 3 | Built | Name, price, colour, description, then "Make the 3D model" with the credit it uses | No credits (save draft, buy credits) |
| V8 | **Listing: being made** | `/dashboard/products/[id]` | Built | Progress while the model is made, "You can leave this page" | Taking longer than usual, failed (free retry) |
| V9 | **Listing: check your model** | same | Built | 3D model with the room-view button, the size, two checks, "Approve and publish", "Make it again" | Approved and waiting for SeeAm's check, flagged size difference |
| V10 | **Listing: live** | same | Built | Share box (copy link, WhatsApp, open page, QR code), activity for 7 and 30 days, photos, model details | |
| V11 | **Listing: needs new photos** | same (Draft with a note) | Built | Note from SeeAm with what to change, link to the photo guide, "Upload new photos" | |
| V12 | **Listing: rejected** | same | Built | Reason, whether the credit was refunded, contact support | |
| V13 | **Edit listing details** | `/dashboard/products/[id]/edit` | Built | Change name, price, colour, description at any time. Size and photos can't change after the model exists (that needs a remake) | |
| V14 | **Replace photos and size for a remake** | `/dashboard/products/[id]/photos` | Built | Swap one or more photos, then make the model again (free once) | |
| V15 | **Hide or delete a listing** | dialog on V10 | Built | Take a live listing offline (link shows S6) or delete a draft. Confirms what happens to the link | |
| V16 | **Credits** | `/dashboard/credits` | Built | Balance, three bundles, payment history | Payment succeeded, payment failed, test mode |
| V17 | **Checkout** | Flutterwave hosted page | MVP | Card, bank transfer, USSD. Not designed by us; we design the return | |
| V18 | **Payment result** | `/dashboard/credits?paid` | Built (basic) | Confirms credits added, or explains the failure | Pending bank transfer |
| V19 | **Receipt** | `/dashboard/credits/receipt/[ref]` | Next | Printable receipt for one payment (PB-5) | |
| V20 | **Shop profile** | `/dashboard/profile` | Built | Logo, shop name, WhatsApp, city, Instagram, website, email, log out | Invalid WhatsApp number |
| V21 | **Shop link and QR** | `/dashboard/share` | Next | The shop page link, a shop QR code, and a ready-made WhatsApp status message | |
| V22 | **Activity** | `/dashboard/activity` | Next | All listings compared: views, room views, WhatsApp chats over 7 and 30 days, best performers (AN-2) | No live listings |
| V23 | **Notifications settings** | `/dashboard/profile` section | Next | Choose WhatsApp or SMS for "model ready", "listing live", "new photos needed" | |
| V24 | **Staff** | `/dashboard/staff` | Later | Invite staff by phone, remove them (VA-4) | |

### 2.5 Admin (operations)

| # | Screen | Route | Status | Purpose and contents | States to design |
| --- | --- | --- | --- | --- | --- |
| A1 | **Review queue** | `/admin` | Built | Totals, each waiting model in 3D with size report and flags, note to vendor, approve, new photos, reject with or without refund, turn 90°, run the optimiser again | Empty queue |
| A2 | **Compare 3D models** | `/admin/compare/[id]` | Built | The vendor's photos, remove backgrounds, run other providers side by side, cost and size of each, pick one for the listing | Running, failed |
| A3 | **Overview** | `/admin/overview` | MVP | Vendors, live listings, revenue, provider spend per listing, provider balances with a low-balance warning, failure rate, average time to approval | |
| A4 | **Vendors** | `/admin/vendors` | MVP | Search by name or phone; list with listings, credits and last activity | |
| A5 | **Vendor detail** | `/admin/vendors/[id]` | MVP | Profile, listings, credit ledger, payments, give or remove credits with a reason, mark as trusted (skip review, RV-4), suspend | |
| A6 | **All listings** | `/admin/listings` | MVP | Every listing with status filter, search, and unpublish | |
| A7 | **Failed jobs** | `/admin/jobs` | MVP | Failed and stuck generation jobs with errors, retry, provider status | |
| A8 | **Payments** | `/admin/payments` | MVP | All payments with status, matching Flutterwave references, manual credit fixes | |
| A9 | **Settings** | `/admin/settings` | Next | Price per bundle, daily cap, default 3D provider, review required or not, admin phone numbers | |
| A10 | **Reports and moderation** | `/admin/reports` | Later | Reported listings, messages and shoppers (MK-8) | |

### 2.6 Messages SeeAm sends (MVP and Next)

These aren't pages, but each needs approved wording and, for WhatsApp, an approved template.

| # | Message | Channel | Status | When |
| --- | --- | --- | --- | --- |
| M1 | Login code | SMS (Termii) | MVP | Log in |
| M2 | Your 3D model is ready to check | WhatsApp or SMS | Next | Job done |
| M3 | Your listing is live, here is the link | WhatsApp or SMS | Next | Goes live |
| M4 | New photos needed, with the reason | WhatsApp or SMS | Next | Admin asks for a reshoot |
| M5 | Payment received | SMS or email | Next | Credits added |
| M6 | Low provider balance | Email or WhatsApp to admin | MVP | Balance below a set level |

### 2.7 Marketplace (Later, module 9)

| # | Screen | Route | Purpose and contents |
| --- | --- | --- | --- |
| K1 | **Marketplace home** | `/shop` | Featured products and shops, categories, city filter (MK-2) |
| K2 | **Search and browse** | `/shop/search` | Search products and shops by name, category, city, price, size |
| K3 | **Category page** | `/shop/c/[category]` | Products in one category, sortable, with size filters ("fits in 120 cm") |
| K4 | **Shopper sign-up and login** | `/account/login` | Phone code, same as vendors (MK-1) |
| K5 | **Saved products** | `/account/saved` | Products saved by the shopper (MK-6) |
| K6 | **Followed shops** | `/account/following` | Shops followed, with their new listings |
| K7 | **Shopper messages** | `/account/messages` | Conversations with vendors about products (MK-4) |
| K8 | **Conversation** | `/account/messages/[id]` | One conversation, with the product pinned at the top |
| K9 | **Vendor inbox** | `/dashboard/messages` | Vendor side of K7 and K8, with reply times (MK-4, MK-9) |
| K10 | **Marketplace settings** | `/dashboard/profile` section | Opt in, business hours, blocked shoppers (MK-7) |
| K11 | **Report a listing or message** | dialog | Reason and details (MK-8) |

### 2.8 TryAm (virtual try-on, later phase)

Kept on the same accounts, pipeline and links. Screens to plan when the phase starts: try-on viewer for shoes, bags and eyewear; capture guidance for wearables; vendor setting to enable try-on per product.

---

## Part 3. Build order

| Step | Screens and work | Needs from the owner |
| --- | --- | --- |
| 1. Deploy the redesign | All **Built** screens to the live site | Go-ahead |
| 2. Real login | P4, M1; switch demo login off when ready | Termii key and sender ID |
| 3. Real payments | V17, V18 states, P5, P8, P9, A8 | Flutterwave keys and webhook hash |
| 4. Missing vendor basics | V1 to V3, V13 to V15, S6 to S8, P6, P7 | None |
| 5. Admin tools | A3 to A7, M6, Cloud Scheduler | None |
| 6. Pilot readiness | Custom domain, phone tests on Android and iPhone | Subdomain choice, 15 minutes with two phones |
| 7. After the pilot starts | S10, P10, V19, V21 to V23, A9, M2 to M5 | WhatsApp Business account for templates |
| 8. Marketplace | K1 to K11, A10 | Decisions on placement fees and ranking |

## Open decisions

1. **Listing lifetime:** how long a listing stays live after one payment (PRD open question). This affects S6, V10 and pricing copy.
2. **Review for trusted vendors:** after how many approved listings a vendor can skip admin review.
3. **Edits after going live:** whether a price change needs re-approval (recommended: no; size and photo changes always do).
4. **Notifications channel:** SMS only at first, or WhatsApp templates from the start.
5. **Domain:** the subdomain for launch (for example `seeam.mactrixxr.space`) and whether to buy a `.ng` name.
