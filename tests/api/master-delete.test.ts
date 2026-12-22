import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as setCode } from "@/app/api/v1/settings/master-code/route";
import { GET as getSettings } from "@/app/api/v1/settings/route";
import { DELETE as delBooking, GET as getBooking } from "@/app/api/v1/bookings/[id]/route";
import { DELETE as delCustomer } from "@/app/api/v1/customers/[id]/route";
import { call, cleanup, cookieOf, mkUser } from "../helpers";

let A = "";
let S = "";
const H = (m: string, h: unknown, path: string, o: Parameters<typeof call>[3] = {}) => call(h as never, m, path, o);
const sql = (s: string, args: unknown[] = []) => db().execute({ sql: s, args: args as never });
const delB = (id: string, code?: string, cookie = A) =>
  H("DELETE", delBooking, `/api/v1/bookings/${id}`, { cookie, params: { id }, headers: code ? { "x-master-code": code } : {} });

async function mkBooking(id: string, status: string, paidOn?: string) {
  await sql("INSERT INTO bookings(id,customer_id,event_name,event_date,pickup_date,return_due_date,status,rental_total,deposit_total,created_by) VALUES (?,?,?,?,?,?,?,?,?,?)",
    [id, "ZT-C9", "T", "2031-05-12", "2031-05-10", "2031-05-12", status, 5000, 3000, "ZT-A1"]);
  await sql("INSERT INTO booking_items(booking_id,garment_id,rental_price,security_deposit,pickup_date,return_due_date,active) VALUES (?,?,?,?,?,?,?)",
    [id, "ZT-MG", 5000, 3000, "2031-05-10", "2031-05-12", status === "CANCELLED" ? 0 : 1]);
  if (paidOn) await sql("INSERT INTO payments(booking_id,kind,amount,mode,paid_on,recorded_by) VALUES (?,?,?,?,?,?)", [id, "ADVANCE", 2000, "CASH", paidOn, "ZT-A1"]);
}

beforeAll(async () => {
  await cleanup();
  await mkUser("ZT-A1", "zt_admin", "admin");
  await mkUser("ZT-S1", "zt_staff", "staff");
  await sql("INSERT INTO customers(id,name,phone) VALUES ('ZT-C9','Zt Del Cust','0000000009')");
  await sql("INSERT INTO garments(id,name,category,size,rack,rental_price,security_deposit) VALUES ('ZT-MG','Zt Gown','Gown','M','R',5000,3000)");
  S = cookieOf(await H("POST", login, "/api/v1/auth/login", { body: { username: "zt_staff", password: "TestPass#1" } }));
  A = cookieOf(await H("POST", login, "/api/v1/auth/login", { body: { username: "zt_admin", password: "TestPass#1" } }));
});
afterAll(cleanup);

describe("setting the Master Delete Code", () => {
  const set = (body: object, cookie = A) => H("POST", setCode, "/api/v1/settings/master-code", { cookie, body });
  it("owner only; needs the login password; exactly 4 digits; never stored or logged in clear", async () => {
    expect((await set({ password: "TestPass#1", newCode: "4821" }, S)).status).toBe(403);
    expect((await set({ password: "TestPass#1", newCode: "48" })).status).toBe(400);
    expect((await set({ password: "TestPass#1", newCode: "48a1" })).status).toBe(400);
    expect((await set({ password: "wrong", newCode: "4821" })).status).toBe(403);
    expect((await get()).data.settings.masterCodeSet).toBe(false);
    expect((await set({ password: "TestPass#1", newCode: "4821" })).status).toBe(200);
    expect((await get()).data.settings.masterCodeSet).toBe(true);
    const stored = String((await sql("SELECT value FROM settings WHERE key='master_code_hash'")).rows[0].value);
    expect(stored.startsWith("pbkdf2$")).toBe(true);
    expect(stored).not.toContain("4821");
    const logs = (await sql("SELECT action,before,after FROM audit_log WHERE entity_id='master_code' AND user_id='ZT-A1'")).rows;
    expect(logs.map((l) => l.action)).toContain("master_code.set");
    expect(JSON.stringify(logs)).not.toContain("4821");
    await sql("DELETE FROM settings WHERE key IN ('master_code_fails','master_code_locked_until')");
  });
  async function get() { return H("GET", getSettings, "/api/v1/settings", { cookie: A }); }
});

describe("permanent delete of a booking", () => {
  it("refuses without a code, with a wrong code, for staff; works with the right code and removes items + payments", async () => {
    await mkBooking("ZT-DB1", "CANCELLED", "2031-05-01");
    expect((await delB("ZT-DB1")).status).toBe(400);
    expect((await delB("ZT-DB1", "0000")).status).toBe(403);
    expect((await delB("ZT-DB1", "4821", S)).status).toBe(403);
    expect((await sql("SELECT 1 FROM bookings WHERE id='ZT-DB1'")).rows).toHaveLength(1);
    const ok = await delB("ZT-DB1", "4821");
    expect(ok.status).toBe(200);
    expect(ok.data).toMatchObject({ ok: true, paymentsRemoved: 1 });
    for (const t of ["bookings WHERE id", "booking_items WHERE booking_id", "payments WHERE booking_id"])
      expect((await sql(`SELECT 1 FROM ${t}='ZT-DB1'`)).rows).toHaveLength(0);
    expect((await H("GET", getBooking, "/api/v1/bookings/ZT-DB1", { cookie: A, params: { id: "ZT-DB1" } })).status).toBe(404);
    expect((await sql("SELECT 1 FROM customers WHERE id='ZT-C9'")).rows).toHaveLength(1); // customer + costume stay
    expect((await sql("SELECT 1 FROM garments WHERE id='ZT-MG'")).rows).toHaveLength(1);
    const a = (await sql("SELECT before FROM audit_log WHERE action='booking.delete' AND entity_id='ZT-DB1'")).rows;
    expect(a).toHaveLength(1);
    expect(JSON.parse(String(a[0].before))).toMatchObject({ status: "CANCELLED", rentalTotal: 5000, garments: ["ZT-MG"] });
    expect((await delB("ZT-DB1", "4821")).status).toBe(404);
  });
  it("a booking that is out on rent cannot be deleted; a closed cash day blocks it until re-opened", async () => {
    await mkBooking("ZT-DB2", "OUT_ON_RENT");
    expect((await delB("ZT-DB2", "4821")).status).toBe(422);
    await sql("UPDATE bookings SET status='CONFIRMED' WHERE id='ZT-DB2'");
    await sql("UPDATE booking_items SET active=0 WHERE booking_id='ZT-DB2'");
    await sql("INSERT INTO payments(booking_id,kind,amount,mode,paid_on,recorded_by) VALUES ('ZT-DB2','ADVANCE',500,'CASH','2031-05-02','ZT-A1')");
    await sql("INSERT INTO cash_closings(id,date,opening_cash,cash_in,cash_refunds,cash_expenses,expected_cash,actual_cash,variance,verified_by) VALUES ('ZT-CC1','2031-05-02',0,500,0,0,500,500,0,'ZT-A1')");
    const blocked = await delB("ZT-DB2", "4821");
    expect(blocked.status).toBe(422);
    expect(blocked.data.error.message).toMatch(/2031-05-02/);
    await sql("DELETE FROM cash_closings WHERE id='ZT-CC1'");
    expect((await delB("ZT-DB2", "4821")).status).toBe(200);
  });
  it("care jobs and photos of the booking stay, only unlinked", async () => {
    await mkBooking("ZT-DB3", "CANCELLED");
    await sql("INSERT INTO care_jobs(id,garment_id,booking_id,kind,vendor_name,out_date,created_by) VALUES ('ZT-CJ1','ZT-MG','ZT-DB3','DRY_CLEAN','V','2031-05-13','ZT-A1')");
    await sql("INSERT INTO photos(id,garment_id,booking_id,kind,object_key,created_by) VALUES ('ZT-PH1','ZT-MG','ZT-DB3','HANDOVER','garments/ZT-MG/zt-ph1.webp','ZT-A1')");
    expect((await delB("ZT-DB3", "4821")).status).toBe(200);
    expect((await sql("SELECT booking_id FROM care_jobs WHERE id='ZT-CJ1'")).rows[0].booking_id).toBeNull();
    expect((await sql("SELECT booking_id FROM photos WHERE id='ZT-PH1'")).rows[0].booking_id).toBeNull();
  });
});

describe("lock after wrong codes", () => {
  it("5 wrong codes lock it (423) even for the right code; the lock expires", async () => {
    await mkBooking("ZT-DB4", "CANCELLED");
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await delB("ZT-DB4", "1111")).status);
    expect(codes).toEqual([403, 403, 403, 403, 423]);
    expect((await delB("ZT-DB4", "4821")).status).toBe(423);
    expect((await sql("SELECT 1 FROM bookings WHERE id='ZT-DB4'")).rows).toHaveLength(1);
    await sql("UPDATE settings SET value='0' WHERE key='master_code_locked_until'");
    expect((await delB("ZT-DB4", "4821")).status).toBe(200);
  });
});

describe("other permanent deletes need the code too", () => {
  it("customer delete refuses without the code; code not set yet -> clear message", async () => {
    await sql("INSERT INTO customers(id,name,phone) VALUES ('ZT-CX','Zt Gone','0000000008')");
    const d = (code?: string) => H("DELETE", delCustomer, "/api/v1/customers/ZT-CX", { cookie: A, params: { id: "ZT-CX" }, headers: code ? { "x-master-code": code } : {} });
    expect((await d()).status).toBe(400);
    expect((await d("9999")).status).toBe(403);
    expect((await d("4821")).status).toBe(200);
    await sql("DELETE FROM settings WHERE key LIKE 'master_code!_%' ESCAPE '!'");
    const none = await d("4821");
    expect(none.status).toBe(422);
    expect(none.data.error.message).toMatch(/not set/i);
  });
});
