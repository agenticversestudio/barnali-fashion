-- 007: unfinished bookings saved by staff ("Drafts"). Not bookings: no stock is held, no booking number is used, nothing reaches reports or Sheets.
CREATE TABLE booking_drafts (
  id         TEXT PRIMARY KEY,                       -- DRF-xxxxxxxx
  owner_id   TEXT NOT NULL REFERENCES users(id),     -- the person who started it
  title      TEXT NOT NULL,                          -- e.g. "Jharana Rai · BDL-023500 · 3 Feb"
  data       TEXT NOT NULL,                          -- the wizard fields as JSON (small)
  updated_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_booking_drafts_owner ON booking_drafts(owner_id, updated_at);
