# BUG_AUDIT: Barnali Fashion CRM (live: barnalifashion-crm.vercel.app)

Audit date 2026-12-19 (server time). Evidence: V = verified live, C = verified in code, ? = suspected / not reproduced.

## What works (verified live, staff + admin)
- Photo upload/register/list/delete via API and via the real UI on a tablet viewport (Cloudinary is configured on this project).
- Full booking lifecycle (quote, create, double-submit race -> exactly 1 booking, payment, pickup), staff blocked (403) on cancel, reports, cash, users, settings.
- 599 mixed reads, 3 parallel users: p50 153 ms, p95 327 ms, max 1.6 s. No horizontal overflow on any of 18 pages at 820px.

## Bugs / risks

### P0: client-visible
| ID | Where | Problem | Evidence |
|---|---|---|---|
| B1 | `components/operations/PhotoCapture.tsx` (handover + damage photos) | Remove (X) button shows only on hover (`group-hover`), so on a tablet or phone it cannot be tapped. Removing only edits local state: the photo row is already saved against the booking, so it stays as evidence + stays in Cloudinary. Thumbnails live in component state and are NOT cleared when the next booking is selected (photoIds is reset, thumbnails are not). `capture="environment"` opens the camera only; no gallery choice. | C |
| B2 | `server/services/photos.ts` `deletePhoto`, `signPhotos`, `signMains` | `storage()` can throw synchronously, so the `.catch()` on `remove` never runs; DB row is deleted first, then a 500 is returned (UI says failed, refresh shows photo gone). Signing a URL for any photo row throws, which would 500 the whole inventory/bookings/calendar list if storage is ever misconfigured or down. | C (live storage currently healthy) |
| B3 | `server/services/garments.ts` -> `mainPhotosStmt` | Card thumbnail only looks at kinds MAIN/FRONT. After "Remove Main Photo" the remaining DETAIL photos never become the card image, so the outfit shows a placeholder though it has photos. New uploads are DETAIL when `photos` is undefined. | C |
| B4 | `context/AuthContext.tsx` | ANY failure of `/auth/me` (timeout, 500, bad signal) clears the user and redirects to login. A shop-wifi blip = "logged out while working". | C |
| B5 | `crm/operations/returns:64, laundry:51, maintenance:44, bookings:72, dashboard:80, CrmHeader:65` | `.catch(() => {})`: failed request shows empty list or endless spinner, no message, no retry. | C |

### P1
| ID | Problem | Evidence |
|---|---|---|
| B6 | `GET /settings` returns ~90 KB because the shop logo is a base64 data URI stored in the settings row; sent on every settings read (every page via BrandMark/settings). | V (90,213 B) |
| B7 | One `/settings` request took ~600 s once (1 in ~700 requests; not reproduced in a 4-min, 599-request hunt). Client aborts at 30 s so the user sees "server taking too long". Server has no per-request DB timeout. | V once, ? cause |
| B8 | Photo upload = 3 sequential calls (presign 0.2 s, PUT via function to Cloudinary 1.3-2 s, register 0.8-1.4 s incl. a CDN HEAD). ~4-5 s on good net; progress text is tiny, inside an 80 px button. | V |
| B9 | `bookingsApi.create` does not invalidate the `customers` client cache, so a new customer is missing from the list for up to 15 s. | C |
| B10 | Staff opening `/crm/billing/expenses` or `/crm/settings` directly gets a page that calls a 403 API and shows an error, instead of an owner-only gate (reports already has one). | V (console 403) |

### P2: product decisions / notes
- B11 Early handover moves the booking's pickup date to today and cannot be undone; a mis-tapped Handover leaves outfits OUT_ON_RENT until return. Ask owner whether an "undo handover" is wanted.
- B12 Login lockout: 5 wrong passwords = account locked 15 min; 10 fails/5 min per IP. Staff sharing one login on one wifi can lock each other out.
- B13 UI validations use the device clock (`todayIST`); a phone with a wrong clock sees wrong "today". Server is correct.
- B14 Cold start: first page ~2.2 s, first login 1.1-1.6 s (PBKDF2). Warm API ~150 ms.
- B15 Pickup page `PhotoCapture` is used with no garmentId (`misc/` keys); orphaned uploads are never cleaned.

## Test data to clean at the end
garments `ZT-QA-A1`, `ZT-QA-A2`; booking `BF-BK-2026-002` (+ items, payments, customer `ZT QA Tester`); user `zt_qa_staff` (+ sessions); audit rows for these.

## Status (2026-12-19)
- B1-B5, B6 (settings 90 KB -> 203 B, verified live), B9, B10: fixed and deployed (commit 0f2ec8b).
- B11: "Undo Handover" added (admin only; Out on Rent -> Confirmed, outfits Available, collected money untouched, audited).
- Open: B7 (one-off 600 s stall, not reproducible), B8 (photo upload 4-5 s), B12-B15 are notes.
- Old Vercel project `barnali-erp` deleted; test data removed from the live DB.
