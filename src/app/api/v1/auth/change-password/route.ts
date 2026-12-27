import { assertSameOrigin, currentSessionHash, hashPassword, requireUser, validatePasswordStrength } from "@/server/auth";
import { audit } from "@/server/audit";
import { tx } from "@/server/db";
import { fail, json, readJson, route } from "@/server/http";
import { verifyPassword } from "@/server/password";
import { req as reqStr } from "@/server/validate";

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;

/**
 * Any signed-in user changes their OWN password. Needs the current password (a stolen open tablet cannot lock the owner out).
 * Wrong current passwords count toward the same 5-try lock as login. All other sessions of this user end; this one stays.
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireUser(req);
  const b = await readJson(req);
  const current = reqStr(b, "currentPassword", { max: 200 });
  const next = reqStr(b, "newPassword", { max: 200 });
  validatePasswordStrength(next);
  if (next === current) fail("VALIDATION", "The new password must be different from the current one.", { field: "newPassword" });
  const keep = await currentSessionHash(req);
  const hash = await hashPassword(next);

  const wrong = await tx(async (t) => {
    const u = (await t.execute({ sql: "SELECT password_hash,failed_count,locked_until FROM users WHERE id=?", args: [me.id] })).rows[0];
    if (!u) return fail("NOT_FOUND", "User not found");
    const lockedUntil = u.locked_until ? Date.parse(String(u.locked_until)) : 0;
    if (lockedUntil > Date.now()) fail("LOCKED", `Too many wrong attempts. Try again in ${Math.ceil((lockedUntil - Date.now()) / 60_000)} minute(s).`);
    if (!(await verifyPassword(current, String(u.password_hash)))) {
      const fails = Number(u.failed_count) + 1;
      await t.execute({
        sql: "UPDATE users SET failed_count=?, locked_until=? WHERE id=?",
        args: [fails >= MAX_FAILS ? 0 : fails, fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MS).toISOString() : null, me.id],
      });
      return fails >= MAX_FAILS ? "locked" : "wrong";
    }
    await t.execute({ sql: "UPDATE users SET password_hash=?, failed_count=0, locked_until=NULL WHERE id=?", args: [hash, me.id] });
    await t.execute({ sql: "DELETE FROM sessions WHERE user_id=? AND token_hash<>?", args: [me.id, keep ?? ""] });
    await audit(t, me.id, "user.change_password", "user", me.id); // never logs any password
    return null;
  });
  if (wrong === "locked") fail("LOCKED", "Too many wrong attempts. Try again in 15 minute(s).");
  if (wrong) fail("FORBIDDEN", "Your current password is wrong.", { field: "currentPassword" });
  return json({ ok: true });
});
