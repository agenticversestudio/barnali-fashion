# Booking E2E results (dev DB, 2 Jan 2027)

Plan: `BOOKING_E2E_TEST_PLAN.md`. Method: real API calls against the running app (35 checks) plus the wizard driven in a real browser (12-costume Feb booking, three bookings in a row from the sidebar). Test data removed afterwards.

## Server / API: all PASS
Single Jan / Feb / Mar, bulk of 12, quote == saved total, overlap refused with a clear message, 1-day buffer respected, Jan-booked costume free in Feb, month/year edges, 7 bookings for one customer (one customer record), rent plan + deposit override, payment, cancel then re-book, reschedule Jan to Feb, edit, handover, late return with refund, dry-clean to care, paging without duplicates.

## Bugs found in the UI and fixed
1. Pickup / return dates always started at "tomorrow to +4 days" (January). A February event still booked in January, and the costume list only showed pieces free in that January window. Fix: the event date now moves pickup and return (pickup = day before, return = 2 days after) until they are typed by hand; an Event date box in the outfit step; the list says which dates it shows and "n of N free".
2. Each category showed only 12 costumes behind a small "Show all" link. Fix: all shown.
3. Fast taps on many costumes lost picks (stale list). Fix: functional state update.
4. Old category / search / price filters stayed when coming back to the outfit step. Fix: cleared.
5. After a booking, the sidebar "Create New Booking" kept showing the old success screen. Fix: opens a clean form; "Book another" button on the success screen.
6. Costume availability and the Orders list could be up to 30 s old (client cache), so a second staff member could pick a piece just booked. Fix: both always reload when opened. The database still refuses a double booking.
7. A restored draft's dates could be overwritten by the event date. Fix: dates that came from a draft are kept.

## Not changed (by design, for the owner to decide)
- One booking has one event and one pickup/return window. Different events or dates per costume need separate bookings.
- Google Sheet is a one-way nightly copy (23:30 IST), not live.
