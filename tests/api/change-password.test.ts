import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { GET as me } from "@/app/api/v1/auth/me/route";
import { POST as changePw } from "@/app/api/v1/auth/change-password/route";
import { POST as changeUn } from "@/app/api/v1/auth/change-username/route";
import { call, cleanup, cookieOf, MC, mkUser, setTestMasterCode } from "../helpers";

const PW = "TestPass#1";
const loginAs = (username: string, password = PW) => call(login as never, "POST", "/api/v1/auth/login", { body: { username, password } });
const change = (cookie: string | undefined, body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  call(changePw as never, "POST", "/api/v1/auth/change-password", { cookie, body, headers });
const rename = (cookie: string | undefined, body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  call(changeUn as never, "POST", "/api/v1/auth/change-username", { cookie, body, headers });

beforeAll(async () => {
  await cleanup();
  await mkUser("ZT-S1", "zt_staff", "staff");
  await mkUser("ZT-A1", "zt_admin", "admin");
  await setTestMasterCode();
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
    expect((await change(c, { currentPassword: "nope-nope-1", newPassword: "NewPass#22" }, MC)).status).toBe(403);
    expect((await change(c, { currentPassword: PW, newPassword: "short" }, MC)).status).toBe(400);
    expect((await change(c, { currentPassword: PW, newPassword: PW }, MC)).status).toBe(400);
    expect((await loginAs("zt_admin")).status).toBe(200); // password unchanged
  });

  it("5 wrong current passwords lock the account for a while", async () => {
    const c = cookieOf(await loginAs("zt_admin"));
    for (let i = 0; i < 5; i++) await change(c, { currentPassword: "wrong-wrong-1", newPassword: "NewPass#22" }, MC);
    const r = await change(c, { currentPassword: PW, newPassword: "NewPass#22" }, MC);
    expect(r.status).toBe(423);
    await db().execute("UPDATE users SET failed_count=0, locked_until=NULL WHERE id='ZT-A1'");
  });

  it("an admin also needs the 4-digit code (missing 400, wrong 403); staff never does", async () => {
    const c = cookieOf(await loginAs("zt_admin"));
    expect((await change(c, { currentPassword: PW, newPassword: "NewPass#22" })).status).toBe(400);
    expect((await change(c, { currentPassword: PW, newPassword: "NewPass#22" }, { "x-master-code": "0000" })).status).toBe(403);
    expect((await loginAs("zt_admin")).status).toBe(200); // unchanged
    const ok = await change(c, { currentPassword: PW, newPassword: "NewPass#22" }, MC);
    expect(ok.status).toBe(200);
    expect((await loginAs("zt_admin", "NewPass#22")).status).toBe(200);
  });
});

describe("owner changes own login ID", () => {
  it("staff cannot; admin needs code and current password; taken or bad ID refused; then the new ID logs in", async () => {
    const staff = cookieOf(await loginAs("zt_staff", "NewPass#22"));
    expect((await rename(staff, { currentPassword: "NewPass#22", newUsername: "zt_boss" }, MC)).status).toBe(403);
    const c = cookieOf(await loginAs("zt_admin", "NewPass#22"));
    const body = { currentPassword: "NewPass#22", newUsername: "ZT_Boss" };
    expect((await rename(c, body)).status).toBe(400); // no code
    expect((await rename(c, body, { "x-master-code": "0000" })).status).toBe(403);
    expect((await rename(c, { ...body, currentPassword: "wrong-wrong-1" }, MC)).status).toBe(403);
    expect((await rename(c, { ...body, newUsername: "zt_staff" }, MC)).status).toBe(422); // taken
    expect((await rename(c, { ...body, newUsername: "bad name!" }, MC)).status).toBe(400);
    const ok = await rename(c, body, MC);
    expect(ok.status).toBe(200);
    expect(ok.data.username).toBe("zt_boss");
    expect((await loginAs("zt_admin", "NewPass#22")).status).toBe(401);
    expect((await loginAs("zt_boss", "NewPass#22")).status).toBe(200);
    expect((await call(me as never, "GET", "/api/v1/auth/me", { cookie: c })).data.user.username).toBe("zt_boss"); // this session stays
    const a = await db().execute("SELECT before, after FROM audit_log WHERE action='user.change_username' AND entity_id='ZT-A1'");
    expect(JSON.stringify(a.rows)).toMatch(/zt_admin/);
  });
});
