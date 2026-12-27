import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { GET as me } from "@/app/api/v1/auth/me/route";
import { POST as changePw } from "@/app/api/v1/auth/change-password/route";
import { call, cleanup, cookieOf, mkUser } from "../helpers";

const PW = "TestPass#1";
const loginAs = (username: string, password = PW) => call(login as never, "POST", "/api/v1/auth/login", { body: { username, password } });
const change = (cookie: string | undefined, body: Record<string, unknown>) => call(changePw as never, "POST", "/api/v1/auth/change-password", { cookie, body });

beforeAll(async () => {
  await cleanup();
  await mkUser("ZT-S1", "zt_staff", "staff");
  await mkUser("ZT-A1", "zt_admin", "admin");
});
afterAll(cleanup);

describe("change my own password", () => {
  it("needs a login", async () => {
    expect((await change(undefined, { currentPassword: PW, newPassword: "NewPass#22" })).status).toBe(401);
  });

  it("staff changes own password: new works, old stops, this session stays, other sessions end, audited", async () => {
    const here = cookieOf(await loginAs("zt_staff"));
    const other = cookieOf(await loginAs("zt_staff"));
    const r = await change(here, { currentPassword: PW, newPassword: "NewPass#22" });
    expect(r.status).toBe(200);
    expect((await call(me as never, "GET", "/api/v1/auth/me", { cookie: here })).status).toBe(200);
    expect((await call(me as never, "GET", "/api/v1/auth/me", { cookie: other })).status).toBe(401);
    expect((await loginAs("zt_staff")).status).toBe(401);
    expect((await loginAs("zt_staff", "NewPass#22")).status).toBe(200);
    const a = await db().execute("SELECT before, after FROM audit_log WHERE action='user.change_password' AND entity_id='ZT-S1'");
    expect(a.rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(a.rows)).not.toMatch(/NewPass|TestPass/);
  });

  it("wrong current password is refused and not changed; short and same passwords are refused", async () => {
    const c = cookieOf(await loginAs("zt_admin"));
    expect((await change(c, { currentPassword: "nope-nope-1", newPassword: "NewPass#22" })).status).toBe(403);
    expect((await change(c, { currentPassword: PW, newPassword: "short" })).status).toBe(400);
    expect((await change(c, { currentPassword: PW, newPassword: PW })).status).toBe(400);
    expect((await loginAs("zt_admin")).status).toBe(200); // password unchanged
  });

  it("5 wrong current passwords lock the account for a while", async () => {
    const c = cookieOf(await loginAs("zt_admin"));
    for (let i = 0; i < 5; i++) await change(c, { currentPassword: "wrong-wrong-1", newPassword: "NewPass#22" });
    const r = await change(c, { currentPassword: PW, newPassword: "NewPass#22" });
    expect(r.status).toBe(423);
  });
});
