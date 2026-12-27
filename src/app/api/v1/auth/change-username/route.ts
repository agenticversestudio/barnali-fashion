import { assertSameOrigin, requireAdmin } from "@/server/auth";
import { audit } from "@/server/audit";
import { tx } from "@/server/db";
import { fail, json, readJson, route } from "@/server/http";
import { requireMasterCode } from "@/server/services/masterCode";
import { checkOwnPassword, failOwnPassword } from "@/server/services/ownCredentials";
import { req as reqStr } from "@/server/validate";

/**
 * The owner (admin) changes their OWN login ID. Needs the current password AND the 4-digit Master Delete Code.
 * Staff cannot change a username; nobody can change someone else's. Audit rows keep the user id, so history is not affected.
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireAdmin(req);
  await requireMasterCode(req, me);
  const b = await readJson(req);
  const current = reqStr(b, "currentPassword", { max: 200 });
  const next = reqStr(b, "newUsername", { min: 3, max: 30 }).toLowerCase();
  if (!/^[a-z0-9._-]+$/.test(next)) fail("VALIDATION", "username: letters, numbers, . _ - only", { field: "newUsername" });

  const outcome = await tx(async (t) => {
    const r = await checkOwnPassword(t, me.id, current);
    if (r !== "ok") return r;
    if (next === me.username) return fail("VALIDATION", "That is already your login ID.", { field: "newUsername" });
    const dup = await t.execute({ sql: "SELECT 1 FROM users WHERE username=? AND id<>?", args: [next, me.id] });
    if (dup.rows.length) return fail("RULE", "That login ID is already taken", { field: "newUsername" });
    await t.execute({ sql: "UPDATE users SET username=?, failed_count=0, locked_until=NULL WHERE id=?", args: [next, me.id] });
    await audit(t, me.id, "user.change_username", "user", me.id, { username: me.username }, { username: next });
    return "ok" as const;
  });
  if (outcome !== "ok") failOwnPassword(outcome);
  return json({ ok: true, username: next });
});
