# Booking billing redesign (PRD + architecture + tasks)

Client problem: staff feel they do not control the amount. Extra-day charge appears on its own, labels are confusing, typing is slow, a refresh loses the form, and the order list does not say plainly "how much to collect".

## Decisions (from the owner, 2026-12-24)

| # | Decision |
|---|---|
| 1 | Extra-day charge is **OFF by default**. Settings (3 days / 20%) become only a starting suggestion when the owner turns the toggle ON. |
| 2 | **Dry clean** and **Transit / Delivery** boxes are removed from New Booking. Backend columns stay (value 0). Old bookings that have them still show them. |
| 3 | "Advance received on (date)" is a **memory aid only**. It is saved as text on the payment, never used by cash closing, reports or any calculation. The booking date, `paid_on`, stays today. |
| 4 | Draft is saved **per user**, never as a booking. Staff sees own drafts. Owner sees every staff member's drafts and can open, change prices and save them. |
| 5 | Username is never editable. Only the password can be reset. |
| 6 | Order list shows **amount to collect in big text**, and under it "of ₹Total, ₹Received already". Table redesign comes later. |
| 7 | Everything below also works on **already saved bookings** (owner Edit details). |

## Billing step (New Booking, last step) - blocks in this order

1. Advance received (₹) + "received on" date (memo)
2. Payment mode
3. Remarks / fitting notes
4. Security deposit (₹): starts from stock value, can be changed or set to 0
5. Extra days toggle (OFF): extra days are counted from the dates, never typed. ON shows days covered and rate in ₹ or %
6. Amount still to collect (big)
7. Summary, each line with a one-line reason, for example `Extra charge (4 extra days × ₹700)`

Number boxes start blank (placeholder 0). Totals are worked out in the browser on every key press with the same functions as the server (`src/server/pricing.ts`); the server re-checks on save.

## Draft

- Phase 1 (now): browser storage, key per user id, expires after 24 hours, revalidated on restore.
- Owner viewing staff drafts needs a place both devices can read. Not possible with browser storage alone. See open question.
- A draft never reserves stock, never takes a booking number, never reaches reports or Google Sheets.

## Tasks

- [x] T1 Cancel: security deposit always returned in full; owner chooses only the rent advance. Report no longer counts deposit as cancellation income. "Deposits held" counts deposit taken at booking.
- [x] T2 Billing step: new labels, blocks, blank boxes, toggle, reasons in summary, remove dry clean / transit
- [x] T3 Instant client-side math
- [x] T4 Advance "received on" memo date
- [x] T5 Drafts + sidebar "Drafts" page
- [x] T6 Order list: big "amount to collect", small recap
- [x] T7 Owner Edit details: deposit and extra toggle on saved bookings
- [x] T8 Settings: username locked, password reset only
- [ ] T9 Test each task locally, then live with ZT data, then clean up

## Draft decision (owner, 2026-12-24)

Browser autosave per user (nothing sent while typing) plus a 'Save as draft' button that stores one small row in `booking_drafts` (not a booking). Staff see their own, the owner sees all. Max 10 per person, removed after 14 days.

## Old open question

Drafts "not in the database" and "owner sees staff drafts" cannot both hold across different phones. Options:
A. Browser only. Owner sees staff drafts only when staff and owner use the same device.
B. A separate `booking_drafts` table, kept apart from bookings. Works on every device. Not a booking in any report.
