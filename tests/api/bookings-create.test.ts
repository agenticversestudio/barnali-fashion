import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as quote } from "@/app/api/v1/bookings/quote/route";
import { GET as listB, POST as createB } from "@/app/api/v1/bookings/route";
import { GET as getB } from "@/app/api/v1/bookings/[id]/route";
import { POST as cancelB } from "@/app/api/v1/bookings/[id]/cancel/route";
import { GET as summary } from "@/app/api/v1/reports/summary/route";
import { call, cleanup, cookieOf, mkUser } from "../helpers";

let custId = "";
let A = "";
let S = "";
const H = (m: string, h: unknown, path: string, o: Parameters<typeof call>[3] = {}) => call(h as never, m, path, o);
const year = new Date().getFullYear();

const body = (over: Record<string, unknown> = {}) => ({
  customer: { name: "Zt Customer", phone: "7999000001", city: "Bargarh" },
  eventName: "Wedding",
  eventDate: "2027-06-12",
  pickupDate: "2027-06-10",
  returnDueDate: "2027-06-12",
  garmentIds: ["ZT-GA"],
  advance: { amount: 2000, mode: "CASH" },
  ...over,
});

beforeAll(async () => {
  await cleanup();
  await mkUser("ZT-A1", "zt_admin", "admin");
  await mkUser("ZT-S1", "zt_staff", "staff");
  await db().batch(
    [
      "INSERT INTO garments(id,name,category,size,rack,rental_price,security_deposit,purchase_cost) VALUES ('ZT-GA','Zt Red Lehenga','Lehenga','M','A-1',5000,3000,25000)",
      "INSERT INTO garments(id,name,category,size,rack,rental_price,security_deposit,purchase_cost) VALUES ('ZT-GB','Zt Sherwani','Sherwani','L','A-2',2000,1500,9000)",
      "INSERT INTO garments(id,name,category,size,rack,rental_price,security_deposit,purchase_cost) VALUES ('ZT-GC','Zt Damaged','Gown','S','A-3',1000,500,3000)",
      "INSERT INTO garments(id,name,category,size,rack,rental_price,security_deposit,purchase_cost) VALUES ('ZT-GD','Zt Race','Gown','S','A-4',1000,500,3000)",
      "UPDATE garments SET status='DAMAGED_REPAIR' WHERE id='ZT-GC'",
    ],
    "write",
  );
  S = cookieOf(await H("POST", login, "/api/v1/auth/login", { body: { username: "zt_staff", password: "TestPass#1" } }));
  A = cookieOf(await H("POST", login, "/api/v1/auth/login", { body: { username: "zt_admin", password: "TestPass#1" } }));
});
afterAll(cleanup);

describe("quote", () => {
  it("totals come from DB prices: owner formula with extras and advance", async () => {
    const r = await H("POST", quote, "/api/v1/bookings/quote", {
      cookie: S,
      body: { garmentIds: ["ZT-GA", "ZT-GB"], pickupDate: "2027-06-10", returnDueDate: "2027-06-12", dryCleanCharge: 300, transitCharge: 200, advance: 2000 },
    });
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ rentalTotal: 7000, depositTotal: 4500, dryCleanCharge: 300, transitCharge: 200, grandTotal: 12000, advance: 2000, balanceDue: 10000, conflicts: [] });
  });
  it("client-sent prices are ignored", async () => {
    const r = await H("POST", quote, "/api/v1/bookings/quote", {
      cookie: S,
      body: { garmentIds: ["ZT-GA"], pickupDate: "2027-06-10", returnDueDate: "2027-06-12", rentalTotal: 1, rentalPrice: 1, depositTotal: 0 },
    });
    expect(r.data.rentalTotal).toBe(5000);
  });
  it("validation + unbookable garments", async () => {
    const q = (b: object) => H("POST", quote, "/api/v1/bookings/quote", { cookie: S, body: b });
    expect((await q({ garmentIds: [], pickupDate: "2027-06-10", returnDueDate: "2027-06-12" })).status).toBe(400);
    expect((await q({ garmentIds: ["ZT-GA"], pickupDate: "2027-06-12", returnDueDate: "2027-06-10" })).status).toBe(400);
    expect((await q({ garmentIds: ["ZT-GA"], pickupDate: "2027-02-30", returnDueDate: "2027-03-01" })).status).toBe(400);
    expect((await q({ garmentIds: ["ZT-GA"], pickupDate: "2027-01-01", returnDueDate: "2027-03-30" })).status).toBe(400); // > 30 days
    expect((await q({ garmentIds: ["ZT-NOPE"], pickupDate: "2027-06-10", returnDueDate: "2027-06-12" })).status).toBe(404);
    const dmg = await q({ garmentIds: ["ZT-GC"], pickupDate: "2027-06-10", returnDueDate: "2027-06-12" });
    expect(dmg.status).toBe(422);
    expect(dmg.data.error.message).toMatch(/ZT-GC/);
  });
  it("unauthenticated → 401", async () => {
    expect((await H("POST", quote, "/api/v1/bookings/quote", { body: {} })).status).toBe(401);
  });
});

describe("create booking", () => {
  let first = "";
  it("creates booking: id format, DB prices, advance payment, customer, derived money", async () => {
    const r = await H("POST", createB, "/api/v1/bookings", { cookie: S, body: { ...body(), rentalTotal: 1, grandTotal: 1 } });
    expect(r.status).toBe(201);
    const b = r.data.booking;
    first = b.id;
    expect(b.id).toMatch(new RegExp(`^BF-BK-${year}-\\d{3}$`));
    expect(b).toMatchObject({
      status: "CONFIRMED", rentalTotal: 5000, depositTotal: 3000, grandTotal: 8000, amountPaid: 2000, balanceDue: 6000, depositStatus: "HELD",
      customer: { name: "Zt Customer", phone: "7999000001", city: "Bargarh" },
    });
    expect(b.items).toHaveLength(1);
    expect(b.payments).toMatchObject([{ kind: "ADVANCE", amount: 2000, mode: "CASH" }]);
    custId = b.customer.id;
  });
  it("second booking gets the next sequential id", async () => {
    const r = await H("POST", createB, "/api/v1/bookings", { cookie: S, body: body({ garmentIds: ["ZT-GB"], customer: { name: "Zt Customer", phone: "7999000001" } }) });
    expect(r.status).toBe(201);
    const n = (id: string) => Number(id.split("-").pop());
    expect(n(r.data.booking.id)).toBe(n(first) + 1);
    expect(r.data.booking.customer.id).toBe(custId); // same phone → same customer
  });
  it("overlapping dates → 409 naming the holder and dates; nothing is written", async () => {
    const before = Number((await db().execute({ sql: "SELECT COUNT(*) n FROM bookings WHERE customer_id=?", args: [custId] })).rows[0].n);
    const r = await H("POST", createB, "/api/v1/bookings", {
      cookie: S, body: body({ pickupDate: "2027-06-11", returnDueDate: "2027-06-14", customer: { name: "Other", phone: "7999000002" } }),
    });
    expect(r.status).toBe(409);
    expect(r.data.error.code).toBe("GARMENT_CONFLICT");
    expect(r.data.error.message).toContain(first);
    expect(r.data.error.message).toMatch(/10 Jun 2027 – 12 Jun 2027/);
    expect(r.data.error.details.conflicts[0]).toMatchObject({ garmentId: "ZT-GA", heldBy: first, from: "2027-06-10", to: "2027-06-12" });
    const after = Number((await db().execute({ sql: "SELECT COUNT(*) n FROM bookings WHERE customer_id=?", args: [custId] })).rows[0].n);
    expect(after).toBe(before);
    expect((await db().execute("SELECT 1 FROM customers WHERE phone='7999000002'")).rows).toHaveLength(0); // customer insert rolled back
  });
  it("quote reports the same conflict before saving", async () => {
    const r = await H("POST", quote, "/api/v1/bookings/quote", { cookie: S, body: { garmentIds: ["ZT-GA"], pickupDate: "2027-06-13", returnDueDate: "2027-06-14" } });
    expect(r.data.conflicts).toHaveLength(1); // buffer day after return
    expect(r.data.conflicts[0].heldBy).toBe(first);
    const ok = await H("POST", quote, "/api/v1/bookings/quote", { cookie: S, body: { garmentIds: ["ZT-GA"], pickupDate: "2027-06-14", returnDueDate: "2027-06-15" } });
    expect(ok.data.conflicts).toHaveLength(0);
  });
  it("rules: advance > total, past pickup, damaged garment, bad phone", async () => {
    const mk = (over: object) => H("POST", createB, "/api/v1/bookings", { cookie: S, body: body({ garmentIds: ["ZT-GD"], pickupDate: "2027-08-01", returnDueDate: "2027-08-02", ...over }) });
    expect((await mk({ advance: { amount: 99999, mode: "CASH" } })).status).toBe(422);
    expect((await mk({ pickupDate: "2020-01-01", returnDueDate: "2020-01-02" })).status).toBe(400);
    expect((await mk({ garmentIds: ["ZT-GC"] })).status).toBe(422);
    expect((await mk({ customer: { name: "X", phone: "123" } })).status).toBe(400);
    expect((await mk({ advance: { amount: -5, mode: "CASH" } })).status).toBe(400);
    expect((await mk({ advance: { amount: 100, mode: "BITCOIN" } })).status).toBe(400);
  });
  it("zero advance is allowed and writes no payment row", async () => {
    const r = await H("POST", createB, "/api/v1/bookings", { cookie: S, body: body({ garmentIds: ["ZT-GD"], pickupDate: "2027-09-01", returnDueDate: "2027-09-02", advance: { amount: 0, mode: "CASH" } }) });
    expect(r.status).toBe(201);
    expect(r.data.booking.payments).toHaveLength(0);
    expect(r.data.booking.balanceDue).toBe(1500);
  });
});

describe("AC1: concurrent bookings of the same garment", () => {
  it("10 parallel create calls, same garment + dates → exactly 1 success, 9 × 409", async () => {
    const reqs = Array.from({ length: 10 }, (_, i) =>
      H("POST", createB, "/api/v1/bookings", {
        cookie: i % 2 ? S : A,
        body: body({ garmentIds: ["ZT-GD"], pickupDate: "2027-10-10", returnDueDate: "2027-10-12", advance: { amount: 500, mode: "UPI" }, customer: { name: `Racer ${i}`, phone: `7999100${String(i).padStart(3, "0")}` } }),
      }),
    );
    const res = await Promise.all(reqs);
    const codes = res.map((r) => r.status).sort();
    expect(codes.filter((c) => c === 201)).toHaveLength(1);
    expect(codes.filter((c) => c === 409)).toHaveLength(9);
    const rows = await db().execute("SELECT COUNT(*) n FROM booking_items WHERE garment_id='ZT-GD' AND pickup_date='2027-10-10'");
    expect(Number(rows.rows[0].n)).toBe(1);
    // losers left no half-written customers
    const racers = await db().execute("SELECT COUNT(*) n FROM customers WHERE name LIKE 'Racer %'");
    expect(Number(racers.rows[0].n)).toBe(1);
  });
});

describe("list + detail", () => {
  it("lists newest first, filters by status/customer/q, paginates", async () => {
    const all = await H("GET", listB, "/api/v1/bookings?q=7999000001", { cookie: S });
    expect(all.status).toBe(200);
    expect(all.data.bookings.length).toBeGreaterThanOrEqual(3);
    const p1 = await H("GET", listB, `/api/v1/bookings?customerId=${custId}&limit=2`, { cookie: S });
    expect(p1.data.bookings).toHaveLength(2);
    expect(p1.data.nextCursor).toBeTruthy();
    const p2 = await H("GET", listB, `/api/v1/bookings?customerId=${custId}&limit=2&cursor=${encodeURIComponent(p1.data.nextCursor)}`, { cookie: S });
    expect(p2.data.bookings.length).toBeGreaterThanOrEqual(1);
    const ids1 = p1.data.bookings.map((b: any) => b.id);
    expect(p2.data.bookings.some((b: any) => ids1.includes(b.id))).toBe(false);
    expect((await H("GET", listB, "/api/v1/bookings?status=COMPLETED&q=7999000001", { cookie: S })).data.bookings).toHaveLength(0);
    expect((await H("GET", listB, "/api/v1/bookings?status=NOPE", { cookie: S })).status).toBe(400);
  });
  it("detail by id; 404 for unknown", async () => {
    const list = await H("GET", listB, "/api/v1/bookings?q=7999000001", { cookie: S });
    const id = list.data.bookings[0].id;
    expect((await H("GET", getB, `/api/v1/bookings/${id}`, { cookie: S, params: { id } })).data.booking.id).toBe(id);
    expect((await H("GET", getB, "/api/v1/bookings/NOPE", { cookie: S, params: { id: "NOPE" } })).status).toBe(404);
  });
});

describe("rent follows the number of days (any length 1-30)", () => {
  const Q = (g: string[], p: string, r: string) =>
    H("POST", quote, "/api/v1/bookings/quote", { cookie: S, body: { garmentIds: g, pickupDate: p, returnDueDate: r } });
  it("1 day and 3 days cost the listed rent; longer stays add 20% per extra day", async () => {
    expect((await Q(["ZT-GA"], "2027-07-01", "2027-07-01")).data).toMatchObject({ rentalTotal: 5000, days: 1 });
    expect((await Q(["ZT-GA"], "2027-07-01", "2027-07-03")).data).toMatchObject({ rentalTotal: 5000, days: 3 });
    expect((await Q(["ZT-GA"], "2027-07-01", "2027-07-10")).data).toMatchObject({ rentalTotal: 12000, days: 10, standardRentTotal: 12000 });
    expect((await Q(["ZT-GA", "ZT-GB"], "2027-07-01", "2027-07-30")).data).toMatchObject({ rentalTotal: 5000 + 1000 * 27 + 2000 + 400 * 27, days: 30 });
  });
  it("create stores the day-based rent per item and on the booking; reschedule reprices", async () => {
    const c = await H("POST", createB, "/api/v1/bookings", {
      cookie: A,
      body: body({ garmentIds: ["ZT-GB"], pickupDate: "2027-08-01", returnDueDate: "2027-08-08", advance: { amount: 500, mode: "UPI" }, customer: { name: "Zt Long", phone: "7999000077" } }),
    });
    expect(c.status).toBe(201);
    const id = c.data.booking.id;
    expect(c.data.booking.rentalTotal).toBe(2000 + 400 * 5); // 8 days
    const items = await db().execute({ sql: "SELECT rental_price FROM booking_items WHERE booking_id=?", args: [id] });
    expect(Number(items.rows[0].rental_price)).toBe(4000);
    const longer = await H("POST", (await import("@/app/api/v1/bookings/[id]/reschedule/route")).POST as never, `/api/v1/bookings/${id}/reschedule`, {
      cookie: A, params: { id }, body: { pickupDate: "2027-08-01", returnDueDate: "2027-08-11", reason: "extend" },
    });
    expect(longer.status).toBe(200);
    expect(longer.data.booking.rentalTotal).toBe(2000 + 400 * 8); // 11 days
    const shorter = await H("POST", (await import("@/app/api/v1/bookings/[id]/reschedule/route")).POST as never, `/api/v1/bookings/${id}/reschedule`, {
      cookie: A, params: { id }, body: { pickupDate: "2027-08-01", returnDueDate: "2027-08-02", reason: "shorter" },
    });
    expect(shorter.status).toBe(200);
    expect(shorter.data.booking.rentalTotal).toBe(2000); // 2 days, within the included 3
  });
});

describe("rent plan per costume, typed in the quote (staff or owner)", () => {
  const Qp = (cookie: string, plans: object, g = ["ZT-GA"], to = "2027-11-03") =>
    H("POST", quote, "/api/v1/bookings/quote", { cookie, body: { garmentIds: g, pickupDate: "2027-11-01", returnDueDate: to, rentPlans: plans } });
  const mk = (cookie: string, over: object, extra: object = {}) =>
    H("POST", createB, "/api/v1/bookings", { cookie, body: body({ customer: { name: "Zt Friend", phone: "7999000066" }, ...extra, ...over }) });

  it("quote: rent, days covered and extra-day charge can each be typed; parts left out use the starting values", async () => {
    // 10 days, rent 3500 covers 4 days, 600 per extra day -> 3500 + 6 x 600
    const r = await Qp(S, { "ZT-GA": { baseRent: 3500, includedDays: 4, extraPerDay: 600 } }, ["ZT-GA"], "2027-11-10");
    expect(r.status).toBe(200);
    expect(r.data.rentalTotal).toBe(3500 + 6 * 600);
    expect(r.data.standardRentTotal).toBe(12000); // 5000 + 7 x 1000 (3 days, 20 %)
    expect(r.data.items[0]).toMatchObject({ garmentId: "ZT-GA", listedRent: 5000, baseRent: 3500, includedDays: 4, extraPerDay: 600, extraDays: 6, total: 7100, standardTotal: 12000 });
    // only the rent typed: days covered stay 3, extra-day charge follows the NEW rent (20 % of 3500 = 700)
    const only = await Qp(A, { "ZT-GA": { baseRent: 3500 } }, ["ZT-GA"], "2027-11-10");
    expect(only.data.items[0]).toMatchObject({ baseRent: 3500, includedDays: 3, extraPerDay: 700, total: 3500 + 7 * 700 });
    // rent covers every day -> total is exactly the typed rent (a flat price); free is allowed
    expect((await Qp(A, { "ZT-GA": { baseRent: 3000, includedDays: 30 } }, ["ZT-GA"], "2027-11-10")).data.rentalTotal).toBe(3000);
    expect((await Qp(A, { "ZT-GA": { baseRent: 0 } })).data.rentalTotal).toBe(0);
  });
  it("quote: bad input refused", async () => {
    for (const bad of [{ baseRent: -5 }, { baseRent: 10.5 }, { includedDays: 0 }, { includedDays: 31 }, { extraPerDay: -1 }]) {
      expect((await Qp(A, { "ZT-GA": bad })).status).toBe(400);
    }
    expect((await Qp(A, { "ZT-NOPE": { baseRent: 100 } })).status).toBe(400);
    expect((await Qp(A, { "ZT-GA": "x" })).status).toBe(400);
  });
  it("create: staff can type the plan too; stored and audited; the saved plan is used again on reschedule", async () => {
    const dates = { pickupDate: "2027-11-01", returnDueDate: "2027-11-03" };
    const c = await mk(S, { ...dates, rentPlans: { "ZT-GA": { baseRent: 3000, includedDays: 3 } }, advance: { amount: 500, mode: "UPI" } });
    expect(c.status).toBe(201);
    const id = c.data.booking.id;
    expect(c.data.booking.rentalTotal).toBe(3000);
    expect(Number((await db().execute({ sql: "SELECT rental_price FROM booking_items WHERE booking_id=?", args: [id] })).rows[0].rental_price)).toBe(3000);
    const a = (await db().execute({ sql: "SELECT before,after,user_id FROM audit_log WHERE action='booking.rent_override' AND entity_id=?", args: [id] })).rows;
    expect(a).toHaveLength(1);
    expect(a[0].user_id).toBe("ZT-S1");
    expect(JSON.parse(String(a[0].before))).toEqual({ "ZT-GA": 5000 });
    expect(JSON.parse(String(a[0].after))["ZT-GA"]).toMatchObject({ total: 3000, baseRent: 3000, includedDays: 3 });
    const rs = await H("POST", (await import("@/app/api/v1/bookings/[id]/reschedule/route")).POST as never, `/api/v1/bookings/${id}/reschedule`, {
      cookie: A, params: { id }, body: { pickupDate: "2027-11-01", returnDueDate: "2027-11-08", reason: "longer" },
    });
    expect(rs.status).toBe(200);
    expect(rs.data.booking.rentalTotal).toBe(3000 + 5 * 600); // 8 days: the saved plan (3000 for 3 days, 600 a day after) is applied to the new stay
    expect(rs.data.booking.items[0].plan).toEqual({ baseRent: 3000, includedDays: 3, extraPerDay: 600 });
  });
  it("owner edits the plan after booking: total worked out on the server and the plan is kept; a flat price drops the plan", async () => {
    const { PATCH } = await import("@/app/api/v1/bookings/[id]/route");
    const patch = (cookie: string, id: string, b: object) => H("PATCH", PATCH, `/api/v1/bookings/${id}`, { cookie, params: { id }, body: b });
    const c = await mk(A, { garmentIds: ["ZT-GB"], pickupDate: "2027-12-01", returnDueDate: "2027-12-05", advance: { amount: 500, mode: "UPI" } }); // 5 days
    expect(c.status).toBe(201);
    const id = c.data.booking.id;
    const first = c.data.booking.items[0];
    expect(first.plan).toBeTruthy();
    expect((await patch(S, id, { rentalPlans: { "ZT-GB": { baseRent: 1000, includedDays: 5, extraPerDay: 0 } } })).status).toBe(403);
    expect((await patch(A, id, { rentalPlans: { "ZT-GB": { baseRent: 1000, includedDays: 31, extraPerDay: 0 } } })).status).toBe(400);
    const ok = await patch(A, id, { rentalPlans: { "ZT-GB": { baseRent: 2500, includedDays: 3, extraPerDay: 300 } } });
    expect(ok.status).toBe(200);
    expect(ok.data.booking.items[0]).toMatchObject({ rentalPrice: 2500 + 2 * 300, plan: { baseRent: 2500, includedDays: 3, extraPerDay: 300 } });
    const flat = await patch(A, id, { rentalPrices: { "ZT-GB": 2000 } });
    expect(flat.data.booking.items[0].rentalPrice).toBe(2000);
    expect(flat.data.booking.items[0].plan).toBeUndefined();
  });
  it("edit an existing booking: owner only, audited, total recalculated, cannot fall below money already received", async () => {
    const { PATCH } = await import("@/app/api/v1/bookings/[id]/route");
    const patch = (cookie: string, id: string, b: object) => H("PATCH", PATCH, `/api/v1/bookings/${id}`, { cookie, params: { id }, body: b });
    const c = await mk(A, { garmentIds: ["ZT-GB"], pickupDate: "2027-11-01", returnDueDate: "2027-11-03", advance: { amount: 3500, mode: "UPI" } });
    expect(c.status).toBe(201);
    const id = c.data.booking.id;
    expect(c.data.booking).toMatchObject({ rentalTotal: 2000, grandTotal: 3500 });
    expect((await patch(S, id, { rentalPrices: { "ZT-GB": 1500 } })).status).toBe(403);
    expect((await patch(A, id, { rentalPrices: { "ZT-NOPE": 1 } })).status).toBe(400);
    expect((await patch(A, id, { rentalPrices: { "ZT-GB": 500 } })).status).toBe(422); // total 2000 < 3500 already paid
    await db().execute({ sql: "DELETE FROM payments WHERE booking_id=?", args: [id] });
    await db().execute({ sql: "INSERT INTO payments(booking_id,kind,amount,mode,paid_on,recorded_by) VALUES (?,?,?,?,?,?)", args: [id, "ADVANCE", 500, "UPI", "2027-10-01", "ZT-A1"] });
    const ok = await patch(A, id, { rentalPrices: { "ZT-GB": 1500 } });
    expect(ok.status).toBe(200);
    expect(ok.data.booking).toMatchObject({ rentalTotal: 1500, grandTotal: 3000 });
    expect(ok.data.booking.items[0].rentalPrice).toBe(1500);
    const a = (await db().execute({ sql: "SELECT before,after FROM audit_log WHERE action='booking.money_edit' AND entity_id=?", args: [id] })).rows;
    expect(JSON.parse(String(a[0].before)).rental).toBe(2000);
    expect(JSON.parse(String(a[0].after)).rental).toBe(1500);
  });
});

describe("extra-day charge as a percent of the rent", () => {
  it("percent is worked out on the rent actually used; rupees and percent together are refused", async () => {
    const q = (plan: object) => H("POST", quote, "/api/v1/bookings/quote", { cookie: S, body: { garmentIds: ["ZT-GA"], pickupDate: "2027-11-01", returnDueDate: "2027-11-10", rentPlans: { "ZT-GA": plan } } });
    const r = await q({ baseRent: 4000, includedDays: 3, extraPercent: 10 }); // 10 % of 4000 = 400 for each of 7 extra days
    expect(r.data.items[0]).toMatchObject({ baseRent: 4000, extraPerDay: 400, extraDays: 7, total: 4000 + 7 * 400 });
    expect((await q({ extraPerDay: 100, extraPercent: 10 })).status).toBe(400);
    expect((await q({ extraPercent: 101 })).status).toBe(400);
  });
  it("no rupee drift: whole-rupee extra day, total = rent + extra days x that rupee amount, for many rents", async () => {
    for (const base of [3500, 3510, 2999, 4333, 1, 12345]) {
      const r = await H("POST", quote, "/api/v1/bookings/quote", { cookie: S, body: { garmentIds: ["ZT-GA"], pickupDate: "2027-11-01", returnDueDate: "2027-11-05", rentPlans: { "ZT-GA": { baseRent: base, includedDays: 3, extraPercent: 20 } } } });
      const it = r.data.items[0];
      expect(Number.isInteger(it.extraPerDay)).toBe(true);
      expect(it.extraPerDay).toBe(Math.round(base * 0.2));
      expect(it.total).toBe(base + 2 * it.extraPerDay);
      expect(r.data.rentalTotal).toBe(it.total);
    }
  });
  it("security deposit at booking: per-costume correction, received amount stored as its own DEPOSIT payment", async () => {
    const mk = (cookie: string, over: object) => H("POST", createB, "/api/v1/bookings", { cookie, body: body({ customer: { name: "Zt Friend", phone: "7999000067" }, ...over }) });
    const q = (b: object) => H("POST", quote, "/api/v1/bookings/quote", { cookie: S, body: { garmentIds: ["ZT-GA"], pickupDate: "2027-12-01", returnDueDate: "2027-12-03", ...b } });
    const r = await q({ deposits: { "ZT-GA": 2500 }, advance: 1000, depositReceived: 2500 });
    expect(r.data).toMatchObject({ depositTotal: 2500, depositReceived: 2500, grandTotal: 5000 + 2500, balanceDue: 7500 - 1000 - 2500 });
    expect(r.data.items[0]).toMatchObject({ listedDeposit: 3000, deposit: 2500 });
    expect((await q({ deposits: { "ZT-NOPE": 1 } })).status).toBe(400);
    const c = await mk(S, { pickupDate: "2027-12-01", returnDueDate: "2027-12-03", deposits: { "ZT-GA": 2500 }, depositReceived: 2500, advance: { amount: 1000, mode: "UPI" } });
    expect(c.status).toBe(201);
    expect(c.data.booking).toMatchObject({ depositTotal: 2500, amountPaid: 3500, balanceDue: 4000 });
    expect(c.data.booking.payments.map((p: { kind: string; amount: number }) => `${p.kind}:${p.amount}`).sort()).toEqual(["ADVANCE:1000", "DEPOSIT:2500"]);
    const au = (await db().execute({ sql: "SELECT before,after FROM audit_log WHERE action='booking.deposit_override' AND entity_id=?", args: [c.data.booking.id] })).rows;
    expect(JSON.parse(String(au[0].before))).toEqual({ "ZT-GA": 3000 });
    expect(JSON.parse(String(au[0].after))).toEqual({ "ZT-GA": 2500 });
    expect((await mk(S, { pickupDate: "2027-12-05", returnDueDate: "2027-12-06", depositReceived: 3001, advance: { amount: 0, mode: "UPI" } })).status).toBe(422); // more than the deposit
  });
  it("cancel: deposit received at booking goes back in full, never becomes shop income; deposits held counts it while confirmed", async () => {
    const held = async () => (await H("GET", summary, "/api/v1/reports/summary?from=2028-01-01&to=2028-01-31", { cookie: A })).data.depositsHeld as number;
    const before = await held();
    const c = await H("POST", createB, "/api/v1/bookings", {
      cookie: S,
      body: body({ customer: { name: "Zt Cancel", phone: "7999000071" }, pickupDate: "2028-01-10", returnDueDate: "2028-01-12", deposits: { "ZT-GA": 2000 }, depositReceived: 2000, advance: { amount: 500, mode: "CASH" } }),
    });
    expect(c.status).toBe(201);
    const id = c.data.booking.id as string;
    expect(await held()).toBe(before + 2000); // deposit taken at booking is already "held"
    // refunding more rent advance than was received (500) is refused, even though 2,500 came in altogether
    expect((await H("POST", cancelB, `/api/v1/bookings/${id}/cancel`, { cookie: A, params: { id }, body: { refundAdvance: { amount: 600, mode: "CASH" } } })).status).toBe(422);
    const r = await H("POST", cancelB, `/api/v1/bookings/${id}/cancel`, { cookie: A, params: { id }, body: { reason: "Changed mind", refundAdvance: { amount: 0, mode: "CASH" } } });
    expect(r.status).toBe(200);
    const b = r.data.booking;
    expect(b).toMatchObject({ status: "CANCELLED", depositStatus: "REFUNDED" });
    const refunds = b.payments.filter((p: { kind: string }) => p.kind === "REFUND");
    expect(refunds.map((p: { amount: number }) => p.amount)).toEqual([2000]); // only the deposit went back; rent advance kept
    expect(await held()).toBe(before); // nothing held any more
    const rep = (await H("GET", summary, "/api/v1/reports/summary?from=2028-01-01&to=2028-01-31", { cookie: A })).data;
    expect(rep.revenue.cancellationIncome).toBe(500); // only the rent advance is income, not the deposit
    const au = JSON.parse(String((await db().execute({ sql: "SELECT after FROM audit_log WHERE action='booking.cancel' AND entity_id=?", args: [id] })).rows[0].after));
    expect(au).toMatchObject({ depositReturned: 2000, advanceKept: 500 });
  });
  it("'received on' date is only a note: stored in the payment note, never changes paid_on or any amount; future date refused", async () => {
    const mkOn = (receivedOn: string | undefined, phone: string, day: string) =>
      H("POST", createB, "/api/v1/bookings", {
        cookie: S,
        body: body({ customer: { name: "Zt Memo", phone }, pickupDate: day, returnDueDate: day, eventDate: day, advance: { amount: 700, mode: "UPI" }, ...(receivedOn ? { receivedOn } : {}) }),
      });
    const past = await mkOn("2026-01-05", "7999000081", "2028-02-10");
    expect(past.status).toBe(201);
    const pay = past.data.booking.payments[0];
    expect(pay.note).toContain("received on 2026-01-05");
    expect(pay.paidOn).not.toBe("2026-01-05"); // cash closing and reports still use the day it was entered
    expect(past.data.booking.amountPaid).toBe(700);
    expect((await mkOn("2999-01-01", "7999000082", "2028-02-12")).status).toBe(400);
    expect((await mkOn(undefined, "7999000083", "2028-02-14")).data.booking.payments[0].note).toBe("Advance at booking");
  });
  it("owner can correct the security deposit of a saved booking: audited, never below the deposit already received, staff refused", async () => {
    const { PATCH } = await import("@/app/api/v1/bookings/[id]/route");
    const patch = (cookie: string, id: string, b: object) => H("PATCH", PATCH, `/api/v1/bookings/${id}`, { cookie, params: { id }, body: b });
    const c = await H("POST", createB, "/api/v1/bookings", {
      cookie: S, body: body({ customer: { name: "Zt Dep", phone: "7999000091" }, pickupDate: "2028-03-10", returnDueDate: "2028-03-10", eventDate: "2028-03-10", depositReceived: 2500, advance: { amount: 500, mode: "CASH" } }),
    });
    const id = c.data.booking.id as string;
    expect(c.data.booking).toMatchObject({ depositTotal: 3000, grandTotal: 8000, balanceDue: 5000 });
    expect((await patch(S, id, { deposits: { "ZT-GA": 100 } })).status).toBe(403);
    expect((await patch(A, id, { deposits: { "ZT-GA": 2000 } })).status).toBe(422); // 2,500 was already received as deposit
    expect((await patch(A, id, { deposits: { "ZT-GA": -1 } })).status).toBe(400);
    expect((await patch(A, id, { deposits: { "ZT-NOPE": 100 } })).status).toBe(400);
    const up = await patch(A, id, { deposits: { "ZT-GA": 4000 } });
    expect(up.status).toBe(200);
    expect(up.data.booking).toMatchObject({ depositTotal: 4000, grandTotal: 9000, balanceDue: 6000 });
    expect(up.data.booking.items[0].securityDeposit).toBe(4000);
    const down = await patch(A, id, { deposits: { "ZT-GA": 2500 } });
    expect(down.data.booking).toMatchObject({ depositTotal: 2500, grandTotal: 7500, balanceDue: 4500 });
    const au = (await db().execute({ sql: "SELECT before,after FROM audit_log WHERE action='booking.deposit_edit' AND entity_id=? ORDER BY id DESC LIMIT 1", args: [id] })).rows[0];
    expect(JSON.parse(String(au.before))).toEqual({ "ZT-GA": 4000 });
    expect(JSON.parse(String(au.after))).toEqual({ "ZT-GA": 2500 });
    // the cancel rule still returns exactly what was received as deposit
    const { POST: cancelRoute } = await import("@/app/api/v1/bookings/[id]/cancel/route");
    const cx = await H("POST", cancelRoute, `/api/v1/bookings/${id}/cancel`, { cookie: A, params: { id }, body: {} });
    expect(cx.data.booking.payments.filter((p: { kind: string }) => p.kind === "REFUND").map((p: { amount: number }) => p.amount)).toEqual([2500]);
  });
});
