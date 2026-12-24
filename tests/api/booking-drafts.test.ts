import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { GET as list, POST as create } from "@/app/api/v1/booking-drafts/route";
import { DELETE as del, GET as getOne, PATCH as patch } from "@/app/api/v1/booking-drafts/[id]/route";
import { call, cleanup, cookieOf, mkUser } from "../helpers";

let A = "";
let S1 = "";
let S2 = "";
const H = (m: string, h: unknown, path: string, o: Parameters<typeof call>[3] = {}) => call(h as never, m, path, o);
const data = { v: 1, customerName: "Zt Draft", selectedGarmentIds: ["ZT-GA"], advanceStr: "500" };

beforeAll(async () => {
  await cleanup();
  await mkUser("ZT-A1", "zt_admin", "admin");
  await mkUser("ZT-S1", "zt_staff", "staff");
  await mkUser("ZT-S2", "zt_staff2", "staff");
  const lg = async (u: string) => cookieOf(await H("POST", login, "/api/v1/auth/login", { body: { username: u, password: "TestPass#1" } }));
  A = await lg("zt_admin");
  S1 = await lg("zt_staff");
  S2 = await lg("zt_staff2");
});
afterAll(cleanup);

describe("booking drafts", () => {
  it("needs a login", async () => {
    expect((await H("GET", list, "/api/v1/booking-drafts")).status).toBe(401);
  });
  it("staff save, reopen, change and delete their own draft; it never becomes a booking", async () => {
    const before = Number((await db().execute("SELECT COUNT(*) c FROM bookings")).rows[0].c);
    const c = await H("POST", create, "/api/v1/booking-drafts", { cookie: S1, body: { title: "Zt Draft · ZT-GA", data } });
    expect(c.status).toBe(201);
    const id = c.data.draft.id as string;
    expect(id).toMatch(/^DRF-/);
    expect(c.data.draft).toMatchObject({ ownerName: "Test zt_staff", data });
    const l = await H("GET", list, "/api/v1/booking-drafts", { cookie: S1 });
    expect(l.data.drafts.map((d: { id: string }) => d.id)).toContain(id);
    expect(l.data.drafts[0].data).toBeUndefined(); // the list is light: no form data
    const u = await H("PATCH", patch, `/api/v1/booking-drafts/${id}`, { cookie: S1, params: { id }, body: { title: "Zt Draft v2", data: { ...data, advanceStr: "900" } } });
    expect(u.data.draft).toMatchObject({ title: "Zt Draft v2", data: { advanceStr: "900" } });
    expect((await H("DELETE", del, `/api/v1/booking-drafts/${id}`, { cookie: S1, params: { id } })).status).toBe(200);
    expect((await H("GET", getOne, `/api/v1/booking-drafts/${id}`, { cookie: S1, params: { id } })).status).toBe(404);
    expect(Number((await db().execute("SELECT COUNT(*) c FROM bookings")).rows[0].c)).toBe(before);
  });
  it("staff cannot see or touch another staff member's draft; the owner sees and can open all", async () => {
    const c = await H("POST", create, "/api/v1/booking-drafts", { cookie: S1, body: { title: "S1 draft", data } });
    const id = c.data.draft.id as string;
    const other = await H("GET", list, "/api/v1/booking-drafts", { cookie: S2 });
    expect(other.data.drafts.map((d: { id: string }) => d.id)).not.toContain(id);
    for (const [m, h] of [["GET", getOne], ["PATCH", patch], ["DELETE", del]] as const)
      expect((await H(m, h, `/api/v1/booking-drafts/${id}`, { cookie: S2, params: { id }, ...(m === "PATCH" ? { body: { title: "x", data } } : {}) })).status).toBe(404);
    const all = await H("GET", list, "/api/v1/booking-drafts", { cookie: A });
    expect(all.data.drafts.map((d: { id: string }) => d.id)).toContain(id);
    expect((await H("GET", getOne, `/api/v1/booking-drafts/${id}`, { cookie: A, params: { id } })).data.draft.data).toEqual(data);
    // owner saves it: the draft keeps its owner, and shows who changed it last
    const u = await H("PATCH", patch, `/api/v1/booking-drafts/${id}`, { cookie: A, params: { id }, body: { title: "S1 draft, rate fixed", data: { ...data, advanceStr: "1000" } } });
    expect(u.data.draft).toMatchObject({ ownerName: "Test zt_staff", updatedByName: "Test zt_admin" });
  });
  it("limits: 10 drafts per person, size cap, bad input refused; old drafts expire", async () => {
    for (let i = 0; i < 9; i++) expect((await H("POST", create, "/api/v1/booking-drafts", { cookie: S2, body: { title: `d${i}`, data } })).status).toBe(201);
    expect((await H("POST", create, "/api/v1/booking-drafts", { cookie: S2, body: { title: "tenth", data } })).status).toBe(201);
    expect((await H("POST", create, "/api/v1/booking-drafts", { cookie: S2, body: { title: "eleventh", data } })).status).toBe(422);
    expect((await H("POST", create, "/api/v1/booking-drafts", { cookie: S1, body: { title: "big", data: { x: "a".repeat(25_000) } } })).status).toBe(400);
    expect((await H("POST", create, "/api/v1/booking-drafts", { cookie: S1, body: { title: "", data } })).status).toBe(400);
    expect((await H("POST", create, "/api/v1/booking-drafts", { cookie: S1, body: { title: "arr", data: [1] } })).status).toBe(400);
    await db().execute("UPDATE booking_drafts SET updated_at='2020-01-01T00:00:00.000Z' WHERE owner_id='ZT-S2'");
    const l = await H("GET", list, "/api/v1/booking-drafts", { cookie: S2 });
    expect(l.data.drafts).toEqual([]); // two weeks untouched = gone
  });
});
