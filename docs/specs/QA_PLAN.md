# QA Plan: Barnali Fashion CRM (client trust recovery)

Target (only live project): https://barnalifashion-crm.vercel.app (GitHub `agenticversestudio/barnali-fashion`, `master`).
The old `barnali-erp.vercel.app` project is retired; local `.vercel/` link removed.

## Why a new plan
Client reported: photos not removable, long loading, "add" not working. The earlier Antigravity QA passed everything because it
(1) was told photo storage "not configured = not a bug", (2) ran as admin on desktop, fast network, one user, (3) never used touch.

## Layers
| Layer | What | How |
|---|---|---|
| L1 | Code audit per pipeline (UI -> api client -> route -> service -> DB) | read code: silent catches, hover-only UI, stale state, partial writes, role gates |
| L2 | Live API probes | staff + admin sessions, full lifecycle, race tests, 600-request latency/stall hunt |
| L3 | Real browser (headless Chrome, tablet 820px, touch) | every page, console/network errors, overflow, photo upload+remove through the UI |
| L4 | Failure injection | slow net, timeouts, 401 mid-session, double submit |
| L5 | Regression tests | each fixed bug gets a vitest case |

## Staff workflows
login -> dashboard alerts -> inventory (search/filter) -> add outfit (+photo) -> outfit detail (rack, photo add/remove)
-> customers -> booking wizard (outfits, customer, dates, conflict, quote, advance, WhatsApp slip) -> orders + add payment
-> handover (balance+deposit, handover photos) -> return (inspection, damage photos, late fee, refund now/pending, dry clean/repair)
-> care/laundry/maintenance (create, receive) -> calendar -> invoice print/WhatsApp. Must be blocked: reports, cash, staff accounts, settings, cancel, reschedule, purchase cost.

## Owner (admin) workflows
All staff flows plus: cancel/reschedule, money edit, cash closing (close/reopen), expenses CRUD, deposit register, reports + CSV,
staff accounts (create/disable/reset/kill sessions), settings (late fee, vendor, logo), sheets sync, profit stats, retire outfit.

## Data safety
Test data prefix `ZT-QA-` / `ZT QA`; staff test user `zt_qa_staff`. All removed at the end (targeted delete), never `db:wipe`.

## Phases
0 audit (this doc + BUG_AUDIT.md) -> 1 P0 fixes (photos, silent errors, session) -> 2 speed/payload -> 3 regression tests + final live pass.
Each fix: typecheck + tests, then a checkpoint commit. Push to `master` deploys to the client's live app, so push only on owner OK.
