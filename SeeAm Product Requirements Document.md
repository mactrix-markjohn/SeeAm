# SeeAm: Product Requirements Document

Dec 6, 2026 · @Someone

## Overview

SeeAm lets Nigerian businesses turn multi-view phone photos of a physical product into a true-to-size 3D model. Customers open it from a shareable link and place it in their own room using augmented reality (AR). The name is Pidgin for "see it". Virtual try-on is planned to launch later under the sister name TryAm.

**Problem.** Nigerian shoppers buying furniture, bags, shoes and décor online can't judge size, shape or how a product fits their space. Many won't buy without visiting the shop. That limits sellers to foot traffic and leads to returns and disputes when items arrive.

**Solution.** A vendor uploads 2–4 photos and the real dimensions of a product. Tripo AI generates a 3D model, and the platform rescales and compresses it for mobile. Once the vendor approves the model, they get a link to share on WhatsApp, Instagram or their website. The link opens a product page built on Google Model Viewer. Customers can spin the product in 3D and tap "View in your space" to see it at real size in their room.

**Vision.** The first version covers product placement (furniture, bags, shoes, tables, vases and similar items). Later phases add virtual try-on for wearables such as shoes, bags, eyewear and clothing, using the same vendor accounts, model pipeline and share links.

## Goals, non-goals and success metrics

Version 1 succeeds when a small vendor can get from photos to a working, true-to-size AR link in under a day, without technical help.

**Goals**

- Vendors create 3D product listings from phone photos, with no 3D skills
- Every model shows at real-world size in AR, matched to the dimensions the vendor entered
- Product links load fast on mid-range Android phones over 4G and preview well in WhatsApp
- Customers can contact the seller on WhatsApp from the product page
- Vendors pay per 3D listing through Flutterwave

**Non-goals for version 1**

- Virtual try-on (face, foot or body tracking)
- Checkout, carts or order management (sales stay on WhatsApp)
- Native iOS or Android apps (the platform is web only)
- Monthly subscription plans
- Vendors editing 3D models themselves

**Success metrics** (proposed targets, to confirm after the pilot)

| Metric | Target |
| --- | --- |
| Models approved without a reshoot | 70% or more |
| Time from upload to approved model | Under 24 hours |
| Product page first load on 4G | Under 3 seconds to first view |
| Model file size | Under 5 MB (aim for 2–3 MB) |
| Visitors who open the 3D or AR view | 40% or more |
| Visitors who tap "Chat seller on WhatsApp" | 10% or more |
| Pilot vendors who pay for a second batch of listings | 50% or more |

## Users

Three kinds of user share the platform. Vendors create listings, shoppers view them, and the operations team checks quality.

| User | Who they are | What they need |
| --- | --- | --- |
| Vendor | Owner or staff of a small or medium Nigerian business selling physical goods (furniture, bags, shoes, décor). Sells mainly through WhatsApp, Instagram and a physical shop. Uses a mid-range Android phone. | Simple photo guidance, a model they trust, a link they can paste into WhatsApp, low per-listing cost |
| Shopper | A customer in Nigeria browsing on a phone, often on mobile data. Opens links from WhatsApp chats, status updates or Instagram. | Fast load, the product at true size in their room, an easy way to message the seller |
| Shopper with an account (future) | A shopper who signs up to browse storefronts, save products and message vendors inside SeeAm (module 9) | Discovery across vendors, saved items, a reliable way to reach and hear back from sellers |
| Admin (operations) | The platform team | A review queue to approve, reject or request reshoots; credit and payment tracking; vendor support tools |

## Core user flow

&#91;embedded content: core flow · vendor upload to shopper chat\]

A listing goes live only after it has been rescaled to the vendor's measurements and approved. Shoppers reach it from a WhatsApp link and close the loop by chatting with the seller.

## Functional requirements

Requirements are grouped into nine modules (module 9 is planned for after the MVP). P0 means it must ship in the MVP, P1 means it should ship in the MVP if time allows, and P2 means later.

### 1. Vendor accounts

| ID | Requirement | Priority |
| --- | --- | --- |
| VA-1 | Sign up and log in with phone number and one-time code (SMS or WhatsApp), with email as a fallback | P0 |
| VA-2 | Business profile: business name, logo, WhatsApp number, city/area, optional Instagram and website | P0 |
| VA-3 | Dashboard listing all products with status (Draft, Processing, Needs review, Live, Rejected) and view counts | P0 |
| VA-4 | Several staff logins per business | P2 |

### 2. Photo upload and capture guidance

| ID | Requirement | Priority |
| --- | --- | --- |
| PU-1 | Guided upload with a slot for each angle: front, back, left or right side, and three-quarter. At least 2 and at most 4 photos | P0 |
| PU-2 | Illustrated tips before upload: plain light background, even lighting with no harsh shadows, whole product in frame, no other objects, phone at product height | P0 |
| PU-3 | Automatic checks on each photo: minimum resolution (e.g. 1024 px on the short side), blur and darkness detection, with a warning and a retake option | P1 |
| PU-4 | Optional background removal before sending photos to Tripo | P1 |
| PU-5 | Upload works on slow connections: compress on the device, resume interrupted uploads, show progress | P0 |
| PU-6 | Product details: name, category, price (₦, optional), short description, colour/variant name | P0 |

### 3. Real-world dimensions (critical)

| ID | Requirement | Priority |
| --- | --- | --- |
| DM-1 | Vendor must enter height, width and depth before generation. Units are cm by default, with inches available | P0 |
| DM-2 | Pictures for each category showing what each measurement means (e.g. for a chair, height runs from the floor to the top of the backrest) | P0 |
| DM-3 | After generation, the system scales the model so its bounding box matches the entered dimensions. The model is placed on the floor (bottom at y = 0) and faces forward | P0 |
| DM-4 | Sanity check: flag a model whose proportions differ from the entered dimensions by more than about 15% on any axis, for admin review | P0 |
| DM-5 | Product page shows the dimensions as text next to the viewer | P0 |
| DM-6 | Model Viewer AR set to fixed scale so shoppers can't resize the model in their room (`ar-scale="fixed"`) | P0 |

### 4. 3D generation and optimisation pipeline

| ID | Requirement | Priority |
| --- | --- | --- |
| GN-1 | Send photos to Tripo's multiview-to-3D API as an async job; track job status; retry on failure | P0 |
| GN-2 | Use a model setting that suits mobile (e.g. Tripo P1, or a face limit of about 20,000–50,000 faces), not the highest-detail models | P0 |
| GN-3 | Store the raw Tripo GLB right away, because Tripo's download links expire | P0 |
| GN-4 | Optimisation step: rescale (DM-3), merge meshes, compress geometry (Draco or meshopt), resize textures (max 2048 px, 1024 px by default), convert textures to KTX2 or WebP | P0 |
| GN-5 | Output file under 5 MB, ideally 2–3 MB. Jobs over the limit are compressed further or flagged | P0 |
| GN-6 | Make a poster image (a still render) for the page's loading state and the WhatsApp link preview | P0 |
| GN-7 | Make a USDZ file for iOS Quick Look ahead of time if Model Viewer's automatic USDZ is not good enough in testing | P1 |
| GN-8 | Track Tripo credit cost for each job | P0 |

### 5. Review and approval

| ID | Requirement | Priority |
| --- | --- | --- |
| RV-1 | Vendor previews the model in 3D and AR before publishing, then chooses Approve or Request regeneration | P0 |
| RV-2 | Admin review queue: every new model is checked by the team before going live during the pilot. Admin can approve, reject with a reason, or ask for a reshoot with tips | P0 |
| RV-3 | Each listing includes a set number of free regenerations (e.g. 1). After that, regenerations use paid credit | P1 |
| RV-4 | Admin review becomes optional per vendor once their quality record is good | P2 |

### 6. Shareable product page (shopper side)

| ID | Requirement | Priority |
| --- | --- | --- |
| SP-1 | Each product gets a short, readable URL, e.g. `seeam.ng/p/vendor-name/product-name` | P0 |
| SP-2 | Page uses Google `<model-viewer>`: poster image first, 3D model loaded lazily, camera controls, AR button (`ar ar-modes="webxr scene-viewer quick-look"`) | P0 |
| SP-3 | Clear primary button: "View in your space". If the phone can't do AR, the 3D viewer stays usable and a short message explains | P0 |
| SP-4 | "Chat seller on WhatsApp" button that opens `wa.me/<number>` with a pre-filled message naming the product and link | P0 |
| SP-5 | Open Graph and Twitter meta tags (title, price, poster image, description) so the link shows a rich preview in WhatsApp, Instagram and X | P0 |
| SP-6 | Vendor storefront page listing all of a vendor's live products | P1 |
| SP-7 | QR code for each product, which vendors can print for their physical shop | P1 |
| SP-8 | Short AR how-to ("point your phone at the floor, move slowly") shown before AR opens | P1 |
| SP-9 | Embed code so vendors can put the viewer on their own website | P2 |

### 7. Payments and billing

| ID | Requirement | Priority |
| --- | --- | --- |
| PB-1 | Vendors buy listing credits in naira through Flutterwave (card, bank transfer, USSD) | P0 |
| PB-2 | One credit = one 3D listing (generation, optimisation, hosting, share link). Credits are used when generation starts | P0 |
| PB-3 | Credit bundles at lower unit prices (e.g. 1, 5, 20 listings) | P1 |
| PB-4 | A refund or free retry when a model fails admin review for reasons outside the vendor's control | P0 |
| PB-5 | Payment history and receipts in the dashboard | P1 |
| PB-6 | Monthly plans for larger stores | P2 |

### 8. Analytics

| ID | Requirement | Priority |
| --- | --- | --- |
| AN-1 | For each product: page views, 3D interactions, AR launches, WhatsApp taps | P0 |
| AN-2 | Vendor dashboard showing these numbers over the last 7 and 30 days | P1 |
| AN-3 | Admin view of totals across vendors and Tripo cost per listing | P1 |

### 9. Shopper accounts and marketplace (future)

Later, SeeAm grows from share links into a place where shoppers come to browse. Anyone can sign up as a shopper, discover vendors and their storefronts, view products in 3D and AR, and contact the vendor from inside SeeAm. Vendor accounts, listings and the model pipeline stay the same. Sales still happen between shopper and vendor; checkout remains out of scope.

| ID | Requirement | Priority |
| --- | --- | --- |
| MK-1 | Shopper sign-up and login (phone code, same flow as vendors). Browsing stays possible without an account | P2 |
| MK-2 | Marketplace home: browse and search live products and storefronts by category, city/area and price | P2 |
| MK-3 | Public vendor storefronts linked from the marketplace (builds on SP-6), with business details and all live products | P2 |
| MK-4 | In-platform messaging: shopper sends an enquiry about a product; vendor replies from the dashboard; WhatsApp stays available as an alternative | P2 |
| MK-5 | Notifications to the vendor for new messages (SMS or WhatsApp) and to the shopper for replies | P2 |
| MK-6 | Shoppers save products and follow vendors | P2 |
| MK-7 | Vendor controls: opt in to marketplace listing, set business hours, block or report abusive shoppers | P2 |
| MK-8 | Moderation and safety: report a listing or message, admin review, rate limits on messages to prevent spam | P2 |
| MK-9 | Analytics: marketplace views, enquiries and reply times per vendor (extends AN-1) | P2 |

**Open points:** whether to charge vendors for marketplace placement, how to rank listings, and how shopper data is handled under the Nigeria Data Protection Act 2023 (shoppers become identifiable once they have accounts and send messages).

## Technical architecture

The platform is a web app with an async job pipeline. Tripo creates the raw model, an optimisation worker makes it true-to-size and light, and a CDN serves the result to a Model Viewer page. The stack below is a recommendation; the development team can swap like for like.

| Layer | Recommended choice | Notes |
| --- | --- | --- |
| Vendor dashboard and product pages | Next.js (React), server-rendered | Product pages must render server-side so WhatsApp and Instagram crawlers read the Open Graph tags |
| 3D viewer | Google `<model-viewer>` (latest stable) | AR via WebXR and Scene Viewer on Android, Quick Look on iOS |
| API | Node.js (NestJS or Express) or Python (FastAPI) | REST; vendor auth, products, jobs, payments |
| Database | PostgreSQL (e.g. Supabase or Neon) | Vendors, products, jobs, credits, events |
| Job queue | Redis plus BullMQ, or a managed queue | Generation and optimisation run as background jobs |
| 3D generation | Tripo API, multiview-to-3D | Tripo's own API directly (account, subscription and credits already in place). Keep it behind one internal interface so another provider can be added later if needed |
| Optimisation worker | Node with `gltf-transform` (or Blender headless for hard cases) | Rescale, Draco/meshopt, KTX2/WebP textures, poster render |
| Storage and CDN | Cloudflare R2 plus Cloudflare CDN, or S3 plus CloudFront | Models, posters and photos; CDN edge close to Lagos |
| Payments | Flutterwave | Webhooks add credits |
| Auth and messaging | Phone OTP via Termii or Twilio; WhatsApp Business API later | Termii has Nigerian sender support |
| Analytics | PostHog or a simple events table | Page view, 3D interaction, AR launch, WhatsApp tap |

**Core data model**

- **Vendor**: id, business name, logo, WhatsApp number, city, credit balance
- **Product**: id, vendor id, name, category, price, description, height/width/depth (cm), status, slug
- **Photo**: id, product id, angle (front/back/side/three-quarter), storage URL, quality score
- **Model job**: id, product id, Tripo task id, status, raw GLB URL, optimised GLB URL, USDZ URL, poster URL, file size, face count, credit cost, error
- **Payment**: id, vendor id, provider, reference, amount (₦), credits added, status
- **Event**: product id, type (view, 3D interaction, AR launch, WhatsApp tap), timestamp, device type
- *Later (module 9):* **Shopper** (id, phone, name, city), **Conversation** (shopper id, vendor id, product id), **Message** (conversation id, sender, body, read at), **Saved item** (shopper id, product id)

**Generation job steps**

1. Vendor submits photos and dimensions; one credit is reserved.
2. The API uploads the photos and calls Tripo multiview-to-3D, then stores the task id.
3. The worker polls (or receives a webhook) until the task succeeds, then downloads and stores the raw GLB at once.
4. The optimisation worker rescales the model to the entered dimensions, puts it on the floor, compresses it and renders the poster.
5. The worker checks file size and proportions. If either fails, the product goes to admin review with a flag.
6. The vendor previews and approves; the admin approves during the pilot.
7. The product goes live: CDN URLs are set and the share link is active. The credit is used up.

## Non-functional requirements

The product page must work well on a mid-range Android phone (around ₦80,000–150,000) over Nigerian 4G, because that is where most shoppers will open it.

| Area | Requirement |
| --- | --- |
| Page weight | HTML, CSS, JS and poster under 500 KB before the model loads; model loads only after the poster shows |
| Model size | Optimised GLB under 5 MB, aim for 2–3 MB; textures 1024 px by default |
| Load time | Poster visible in under 3 seconds on 4G; model interactive in under 8 seconds |
| Device support | 3D viewer works on any modern mobile browser. AR works on ARCore-supported Android phones (Scene Viewer or WebXR) and iPhones with iOS Quick Look. Phones without AR get the 3D viewer and a clear message, never an error |
| Browsers | Chrome for Android, Samsung Internet, Safari iOS, WhatsApp and Instagram in-app browsers. Test the AR button inside in-app browsers and offer "Open in Chrome" if AR is blocked there |
| Scale accuracy | AR model within ±2 cm (or 3%) of the entered dimensions on each axis |
| Availability | 99.5% uptime for product pages; pages are static and cached at the CDN edge |
| Data and privacy | Comply with the Nigeria Data Protection Act 2023. Store only the vendor data needed. Shopper analytics stay anonymous, and AR camera feeds never leave the phone |
| Security | HTTPS everywhere; signed upload URLs; payment webhooks verified by signature; rate limits on generation |
| Cost control | Each vendor has a daily generation cap. Tripo spend is tracked per job, with an alert above a set budget |
| Accessibility | Viewer has alt text; buttons have labels and at least 44 px touch targets; good contrast |

## Pricing and payments

The platform charges per 3D listing, not by subscription, at first. Each listing costs real Tripo credits, and per-product pricing is easier for small vendors to accept.

- **Unit:** one credit = one live 3D listing, covering generation, optimisation, review, hosting and the share link.
- **Payment:** naira via Flutterwave, by card, bank transfer or USSD.
- **Bundles:** lower unit prices for larger bundles (e.g. 1, 5 and 20 listings).
- **Retries:** one free regeneration per listing. Failures caused by the platform are always free.
- **Later:** monthly plans for larger stores with many products, and possibly a small yearly hosting fee to keep listings live.

**Proposed launch price: ₦1,500 per listing.** Estimated cost and margin for one listing, assuming 20–40 Tripo credits at about $0.01 each and ₦1,380 to $1:

| Item | One generation | With one free regeneration |
| --- | --- | --- |
| Price paid by vendor | ₦1,500 | ₦1,500 |
| Flutterwave fee (2% plus 7.5% VAT on the fee) | −₦32.25 | −₦32.25 |
| Tripo credits (20–40) | −₦276 to −₦552 | −₦552 to −₦1,104 |
| Left for hosting, review time and profit | ₦916 to ₦1,192 | ₦364 to ₦916 |

Confirm the real credits per listing in the phase 0 spike. Review the price if the naira weakens a lot or if regeneration rates are high.

## MVP scope and milestones

The MVP is every P0 requirement above, piloted with 10–20 vendors in one city (e.g. Lagos) across furniture, bags, shoes and décor. The durations below are estimates for a team of 2–3 developers.

| Phase | Weeks (estimate) | Delivers | Done when |
| --- | --- | --- | --- |
| 0. Technical spike | 1–2 | Tripo multiview test on 20 real Nigerian product photo sets; rescale and compress script; Model Viewer AR test on 5+ local Android phones and an iPhone | Most test products look right in AR at true size and under 5 MB |
| 1. Pipeline | 3–4 | Job queue, Tripo integration, optimisation worker, storage and CDN | Photos plus dimensions in, optimised GLB and poster out, without manual steps |
| 2. Vendor app | 3–4 | Sign-up, profile, guided upload, dimensions, dashboard, preview and approve | A vendor completes a listing alone on a phone |
| 3. Product page | 2 | Model Viewer page, WhatsApp button, Open Graph previews, short URLs | Link previews correctly in WhatsApp and AR opens on supported phones |
| 4. Admin and payments | 2 | Review queue, Flutterwave credit purchases, refunds, basic analytics | Vendor pays, listing is reviewed and goes live |
| 5. Pilot | 4–6 | Onboard 10–20 vendors, measure the success metrics, fix issues | Metrics reviewed; go or no-go for public launch |

**After the MVP:** storefront pages, QR codes, bundles, embed code, monthly plans, then the shopper marketplace with in-platform messaging (module 9) and the virtual try-on phase.

## Risks and open questions

The biggest risk is model quality from shop-floor phone photos. The spike in phase 0 is there to test it before the full build.

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Poor photos give poor models | Vendors lose trust; reshoot costs | Capture guide, automatic photo checks, background removal, admin review, free retry |
| Wrong scale in AR | Shoppers distrust the product | Required dimensions, automatic rescale, proportion check, fixed AR scale |
| Heavy files on slow, costly data | Shoppers leave before it loads | Compression pipeline, 5 MB cap, poster first, lazy loading |
| Many phones lack AR support | Fewer AR sessions | 3D viewer fallback; set expectations in vendor marketing |
| AR blocked in WhatsApp or Instagram in-app browsers | AR button fails | Test early; "Open in Chrome" prompt |
| Tripo price, quality or API changes | Margin or quality drops | Provider behind one interface; keep raw photos to regenerate; track cost per job; watch the credit balance and top up before it runs out |
| Shiny, transparent or very thin products (glass vases, chrome legs, mesh chairs) | Bad geometry | Flag these categories; manual review; set vendor expectations |
| Naira exchange-rate swings (Tripo bills in USD) | Margins shrink | Review prices quarterly; buy credits in bulk |

**Open questions**

- Securing the SeeAm and TryAm names: trademark in Classes 9 and 42, domains (.ng, .com.ng, .com) and social handles
- Bundle sizes and discounts on top of the ₦1,500 listing price
- Which Tripo model and settings (P1 or H3.1, face limit, texture quality) give the best balance of quality and file size, to settle in the phase 0 spike
- Whether to offer a paid on-site photo service in Lagos for vendors who can't shoot good photos
- How long a listing stays live after one payment
- Whether the colour variants of one product share a model with swapped textures (later)
