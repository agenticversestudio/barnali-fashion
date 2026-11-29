// Per-IP login throttle: 10 failed logins from one IP in the window block that IP, other IPs are unaffected.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { login } from "@/server/auth";

const IP = "203.0.113.77"; // TEST-NET-3, never a real client
const OTHER = "203.0.113.78";
const bad = async (ip?: string): Promise<ApiError> => {
  try {
    await login("zt_nobody_ip", "wrong-password", null, ip);
  } catch (e) {
    return e as ApiError;
  }
  throw new Error("login unexpectedly succeeded");
};
const wipe = () => db().execute({ sql: "DELETE FROM login_attempts WHERE ip IN (?,?)", args: [IP, OTHER] });

beforeAll(wipe);
afterAll(wipe);

describe("login ip throttle", () => {
  it("returns 401 for the first 10 wrong logins, then 423 with a friendly message", async () => {
    for (let i = 0; i < 10; i++) expect((await bad(IP)).code).toBe("UNAUTHENTICATED");
    const e = await bad(IP);
    expect(e.code).toBe("LOCKED");
    expect(e.message).toMatch(/too many attempts, please try again in a few minutes/i);
  });

  it("does not affect another IP", async () => {
    expect((await bad(OTHER)).code).toBe("UNAUTHENTICATED");
  });

  it("is skipped when there is no client IP (direct / non-browser callers)", async () => {
    for (let i = 0; i < 12; i++) expect((await bad(undefined)).code).toBe("UNAUTHENTICATED");
  });

  it("lets the address back in once the window has passed", async () => {
    await db().execute({ sql: "UPDATE login_attempts SET window_start=? WHERE ip=?", args: [new Date(Date.now() - 6 * 60_000).toISOString(), IP] });
    expect((await bad(IP)).code).toBe("UNAUTHENTICATED");
  });
});
