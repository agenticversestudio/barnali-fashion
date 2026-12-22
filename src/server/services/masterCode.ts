import type { SessionUser } from "@/types/api";
import { audit } from "../audit";
import { db } from "../db";
import { fail } from "../http";
import { hashPassword, verifyPassword } from "../password";
import { getSetting } from "./bookings";

// The "Master Delete Code": a 4-digit code only the owner knows. Every PERMANENT delete (booking, customer, costume, expense) needs it.
// Stored hashed in the settings table (no migration). Wrong tries are counted there too and lock the code for a while:
// 4 digits are only 10,000 combinations, so the lock is what makes it safe.
const HASH = "master_code_hash";
const FAILS = "master_code_fails";
const LOCKED_UNTIL = "master_code_locked_until";
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
export const MASTER_CODE_HEADER = "x-master-code";

async function put(key: string, value: string): Promise<void> {
  await db().execute({ sql: "INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", args: [key, value] });
}

export async function masterCodeIsSet(): Promise<boolean> {
  return !!(await getSetting(db(), HASH, ""));
}

/** Failed tries of the owner's code OR password (while setting the code) count together, so a stolen session cannot guess either. */
async function assertNotLocked(): Promise<void> {
  const until = Number(await getSetting(db(), LOCKED_UNTIL, "0"));
  if (Date.now() < until) fail("LOCKED", `Too many wrong tries. Try again in ${Math.max(1, Math.ceil((until - Date.now()) / 60_000))} minute(s).`);
}
async function recordFailure(what: string): Promise<never> {
  const fails = Number(await getSetting(db(), FAILS, "0")) + 1;
  if (fails >= MAX_FAILS) {
    await put(FAILS, "0");
    await put(LOCKED_UNTIL, String(Date.now() + LOCK_MS));
    return fail("LOCKED", `Wrong ${what}. Too many tries: locked for ${LOCK_MS / 60_000} minutes.`);
  }
  await put(FAILS, String(fails));
  return fail("FORBIDDEN", `Wrong ${what}. ${MAX_FAILS - fails} tr${MAX_FAILS - fails === 1 ? "y" : "ies"} left before it locks.`);
}
async function clearFailures(): Promise<void> {
  if (Number(await getSetting(db(), FAILS, "0")) > 0) await put(FAILS, "0");
}

/** Call at the top of every permanent-delete route, after requireAdmin. Throws unless the request carries the right code. */
export async function requireMasterCode(req: Request, admin: SessionUser): Promise<void> {
  const stored = await getSetting(db(), HASH, "");
  if (!stored) return fail("RULE", "The Master Delete Code is not set yet. Set it in Settings first.", { reason: "NOT_SET" });
  await assertNotLocked();
  const code = (req.headers.get(MASTER_CODE_HEADER) ?? "").trim();
  if (!/^\d{4}$/.test(code)) return fail("VALIDATION", "Enter the 4-digit Master Delete Code.", { field: "masterCode" });
  if (!(await verifyPassword(code, stored))) {
    await audit(db(), admin.id, "master_code.wrong", "settings", "master_code");
    return recordFailure("Master Delete Code");
  }
  await clearFailures();
}

/** Owner sets or changes the code; must re-enter their login password. */
export async function setMasterCode(admin: SessionUser, b: Record<string, unknown>): Promise<void> {
  const password = typeof b.password === "string" ? b.password : "";
  const code = typeof b.newCode === "string" ? b.newCode.trim() : "";
  if (!/^\d{4}$/.test(code)) fail("VALIDATION", "The code must be exactly 4 digits.", { field: "newCode" });
  await assertNotLocked();
  const u = (await db().execute({ sql: "SELECT password_hash FROM users WHERE id=?", args: [admin.id] })).rows[0];
  if (!u || !password || !(await verifyPassword(password, String(u.password_hash)))) return recordFailure("password");
  const hadCode = await masterCodeIsSet();
  await put(HASH, await hashPassword(code));
  await clearFailures();
  await audit(db(), admin.id, hadCode ? "master_code.change" : "master_code.set", "settings", "master_code"); // never logs the code itself
}
