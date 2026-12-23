-- Keep the rent plan (rent, days it covers, extra-day charge) with each booked costume, so the booking can show and re-use it.
-- Nullable: older bookings only have the final rent.
ALTER TABLE booking_items ADD COLUMN base_rent INTEGER;
ALTER TABLE booking_items ADD COLUMN included_days INTEGER;
ALTER TABLE booking_items ADD COLUMN extra_per_day INTEGER;
