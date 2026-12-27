import type { Exec } from "../db";
import { fail } from "../http";
import { verifyPassword } from "../password";

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;

/**
 * Check the signed-in user's CURRENT password before they change their own credentials. Wrong tries count toward the same
 * 5-try / 15-minute lock as login. Run inside the caller's transaction; returns "ok" | "wrong" | "locked" so the caller can
 * commit the failure count first and only then answer with an error (an error thrown inside would roll the count back).
 */
export async function checkOwnPassword(t: Exec, userId: string, password: string): Promise<"ok" | "wrong" | "locked"> {
  const u = (await t.execute({ sql: "SELECT password_hash,failed_count,locked_until FROM users WHERE id=?", args: [userId] })).rows[0];
  if (!u) return fail("NOT_FOUND", "User not found");
  const lockedUntil = u.locked_until ? Date.parse(String(u.locked_until)) : 0;
  if (lockedUntil > Date.now()) return "locked";
  if (!(await verifyPassword(password, String(u.password_hash)))) {
    const fails = Number(u.failed_count) + 1;
    await t.execute({
      sql: "UPDATE users SET failed_count=?, locked_until=? WHERE id=?",
      args: [fails >= MAX_FAILS ? 0 : fails, fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MS).toISOString() : null, userId],
    });
    return fails >= MAX_FAILS ? "locked" : "wrong";
  }
  return "ok";
}

export function failOwnPassword(r: "wrong" | "locked"): never {
  if (r === "locked") return fail("LOCKED", "Too many wrong attempts. Try again in 15 minute(s).");
  return fail("FORBIDDEN", "Your current password is wrong.", { field: "currentPassword" });
}
