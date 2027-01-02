# Booking E2E test plan (Jan / Feb / Mar 2027)

Goal: find every place a booking goes wrong for the client (wrong month, missing costumes, stale data, double-booking, money mismatch). Run against the DEV database only (`.env.local`), test ids start with `ZT-`, all removed afterwards. Live data is never touched.

## Booking types to cover
| # | Type | Example |
|---|------|---------|
| A | Single costume, January | 5 Jan to 8 Jan |
| B | Single costume, February (event in Feb) | 10 Feb to 13 Feb |
| C | Single costume, March | 10 Mar to 13 Mar |
| D | Bulk: 12 costumes in ONE booking (Feb) | mixed categories |
| E | Multiple bookings, same customer, one after another (client's 10-booking pattern) | 10 bookings |
| F | Same costume, overlapping dates | must be refused, clearly |
| G | Same costume, back-to-back dates (1 day buffer) | refused inside buffer, allowed after |
| H | Same costume, Jan booked, Feb free | must show in Feb list |
| I | Month / year edges | 30 Dec to 3 Jan, 27 Feb to 2 Mar |
| J | Rent plan / deposit edits, extra-day charge | totals quote == saved |
| K | Lifecycle: pay balance, handover, return, complete | statuses and money |
| L | Cancel then re-book same costume | costume becomes free again |
| M | Reschedule Jan to Feb | costume list and conflicts follow |
| N | Edit details (PATCH) | customer, notes, event |
| O | Drafts save and restore | dates kept |

## Data and sync checks
1. Quote total == created booking total == list total == export total.
2. Bookings list paging (more than 30 bookings): all visible on the Orders page.
3. Costume list for a window: count equals stock minus booked-in-window; with more than 200 costumes paging is followed.
4. Client cache (30 s): a second staff member must not see stale availability while booking.
5. Sheets mirror (one-way, nightly): row counts equal DB counts.
6. Customer upsert: same phone twice keeps one customer, fills blank size/address.

## UI checks (wizard)
1. Event date drives pickup / return until they are typed by hand.
2. Outfit list shows the window it is for and "n of N free".
3. Many taps in a row select every costume.
4. Going back to step 1 clears filters.

## Exit rule
Every failure found is fixed in code, re-run, and only then committed. Results go in `docs/specs/BOOKING_E2E_RESULTS.md`.
