-- 005: per-IP failed-login counter (brute-force guard in front of the per-account lockout)
CREATE TABLE login_attempts (
  ip           TEXT PRIMARY KEY,
  fails        INTEGER NOT NULL DEFAULT 0,
  window_start TEXT NOT NULL
);
