import { assertSameOrigin, currentSessionHash, hashPassword, requireUser, validatePasswordStrength } from "@/server/auth";
import { audit } from "@/server/audit";
import { tx } from "@/server/db";
import { fail, json, readJson, route } from "@/server/http";
import { requireMasterCode } from "@/server/services/masterCode";
import { checkOwnPassword, failOwnPassword } from "@/server/services/ownCredentials";
import { req as reqStr } from "@/server/validate";

/**
 * Any signed-in user changes their OWN password. Needs the current password (a stolen open tablet cannot lock the owner out).
 * An admin also needs the 4-digit Master Delete Code. Wrong current passwords count toward the same 5-try lock as login.
 * All other sessions of this user end; this one stays.
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireUser(req);
  if (me.role === "admin") await requireMasterCode(req, me);
  const b = await readJson(req);
  const current = reqStr(b, "currentPassword", { max: 200 });
  const next = reqStr(b, "newPassword", { max: 200 });
  validatePasswordStrength(next);
  if (next === current) fail("VALIDATION", "The new password must be different from the current one.", { field: "newPassword" });
  const keep = await currentSessionHash(req);
  const hash = await hashPassword(next);

  const outcome = await tx(async (t) => {
    const r = await checkOwnPassword(t, me.id, current);
    if (r !== "ok") return r;
    await t.execute({ sql: "UPDATE users SET password_hash=?, failed_count=0, locked_until=NULL WHERE id=?", args: [hash, me.id] });
    await t.execute({ sql: "DELETE FROM sessions WHERE user_id=? AND token_hash<>?", args: [me.id, keep ?? ""] });
    await audit(t, me.id, "user.change_password", "user", me.id); // never logs any password
    return "ok" as const;
  });
  if (outcome !== "ok") failOwnPassword(outcome);
  return json({ ok: true });
});
