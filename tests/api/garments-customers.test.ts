import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { GET as listG, POST as createG } from "@/app/api/v1/garments/route";
import { GET as availG } from "@/app/api/v1/garments/availability/route";
import { GET as getG, PATCH as patchG, DELETE as delG } from "@/app/api/v1/garments/[id]/route";
import { PATCH as locG } from "@/app/api/v1/garments/[id]/location/route";
import { PATCH as statG } from "@/app/api/v1/garments/[id]/status/route";
import { GET as listC, POST as createC } from "@/app/api/v1/customers/route";
import { GET as getC, PATCH as patchC, DELETE as delC } from "@/app/api/v1/customers/[id]/route";
import { addBooking, addItem, call, cleanup, cookieOf, MC, mkUser, setTestMasterCode } from "../helpers";

let A = "";
let S = "";
const H = (m: string, h: unknown, path: string, o: Parameters<typeof call>[3] = {}) => call(h as never, m, path, o);

beforeAll(async () => {
  await cleanup();
  await mkUser("ZT-A1", "zt_admin", "admin");
  await setTestMasterCode();
  await mkUser("ZT-S1", "zt_staff", "staff");
  A = cookieOf(await H("POST", login, "/api/v1/auth/login", { body: { username: "zt_admin", password: "TestPass#1" } }));
  S = cookieOf(await H("POST", login, "/api/v1/auth/login", { body: { username: "zt_staff", password: "TestPass#1" } }));
  for (const [id, name, colour, cat, rent, dep, cost] of [
    ["ZT-GA", "Zt Red Lehenga", "Red", "Bridal Lehenga", 5000, 3000, 25000],
    ["ZT-GB", "Zt Blue Sherwani", "Blue", "Groom Sherwani", 3000, 2000, 12000],
    ["ZT-GC", "Zt Green Gown", "Green", "Party Gown", 2000, 1000, 6000],
  ] as const) {
    const r = await H("POST", createG, "/api/v1/garments", {
      cookie: A,
      body: { id, name, colour, category: cat, size: "M", rack: "Rack Z-1", rentalPrice: rent, securityDeposit: dep, purchaseCost: cost },
    });
    expect(r.status).toBe(201);
  }
});
afterAll(cleanup);

describe("garments: role redaction (AC4 part)", () => {
  it("staff list never contains purchaseCost; admin list does", async () => {
    const s = await H("GET", listG, "/api/v1/garments?q=Zt", { cookie: S });
    const a = await H("GET", listG, "/api/v1/garments?q=Zt", { cookie: A });
    expect(s.status).toBe(200);
    expect(s.data.garments).toHaveLength(3);
    expect(JSON.stringify(s.data)).not.toMatch(/purchaseCost|purchase_cost|25000/);
    expect(a.data.garments.find((g: any) => g.id === "ZT-GA").purchaseCost).toBe(25000);
  });
  it("detail: staff gets no stats/purchaseCost; admin gets profit", async () => {
    const s = await H("GET", getG, "/api/v1/garments/ZT-GA", { cookie: S, params: { id: "ZT-GA" } });
    const a = await H("GET", getG, "/api/v1/garments/ZT-GA", { cookie: A, params: { id: "ZT-GA" } });
    expect(s.data.garment.stats).toBeUndefined();
    expect(JSON.stringify(s.data)).not.toMatch(/purchaseCost|profit|revenue/);
    expect(a.data.garment.stats).toEqual({ timesRented: 0, revenue: 0, profit: -25000 });
  });
  it("unauthenticated → 401; unknown id → 404", async () => {
    expect((await H("GET", listG, "/api/v1/garments")).status).toBe(401);
    expect((await H("GET", getG, "/api/v1/garments/NOPE", { cookie: S, params: { id: "NOPE" } })).status).toBe(404);
  });
});

describe("garments: search, filter, paging", () => {
  it("search by colour / name / id fragment", async () => {
    expect((await H("GET", listG, "/api/v1/garments?q=blue", { cookie: S })).data.garments.map((g: any) => g.id)).toContain("ZT-GB");
    expect((await H("GET", listG, "/api/v1/garments?q=lehenga", { cookie: S })).data.garments.map((g: any) => g.id)).toContain("ZT-GA");
    expect((await H("GET", listG, "/api/v1/garments?q=ZT-GC", { cookie: S })).data.garments).toHaveLength(1);
  });
  it("LIKE wildcards in q are escaped", async () => {
    expect((await H("GET", listG, "/api/v1/garments?q=%25", { cookie: S })).data.garments).toHaveLength(0);
  });
  it("category + status filters; bad status → 400", async () => {
    const r = await H("GET", listG, "/api/v1/garments?q=Zt&category=Party%20Gown", { cookie: S });
    expect(r.data.garments.map((g: any) => g.id)).toEqual(["ZT-GC"]);
    expect((await H("GET", listG, "/api/v1/garments?status=BOOKED", { cookie: S })).status).toBe(400);
  });
  it("limit + cursor pagination", async () => {
    const p1 = await H("GET", listG, "/api/v1/garments?q=Zt&limit=2", { cookie: S });
    expect(p1.data.garments).toHaveLength(2);
    expect(p1.data.nextCursor).toBe("ZT-GB");
    const p2 = await H("GET", listG, `/api/v1/garments?q=Zt&limit=2&cursor=${p1.data.nextCursor}`, { cookie: S });
    expect(p2.data.garments.map((g: any) => g.id)).toEqual(["ZT-GC"]);
    expect(p2.data.nextCursor).toBeUndefined();
  });
});

describe("garments: admin writes", () => {
  it("staff may add stock (create reaches validation) but cannot edit prices/details", async () => {
    expect((await H("POST", createG, "/api/v1/garments", { cookie: S, body: {} })).status).toBe(400);
    expect((await H("PATCH", patchG, "/api/v1/garments/ZT-GA", { cookie: S, params: { id: "ZT-GA" }, body: { rentalPrice: 1 } })).status).toBe(403);
  });
  it("duplicate id → 422; bad id / negative price → 400", async () => {
    const base = { name: "n", category: "c", size: "M", rack: "r", rentalPrice: 100, securityDeposit: 0 };
    expect((await H("POST", createG, "/api/v1/garments", { cookie: A, body: { ...base, id: "zt-ga" } })).status).toBe(422);
    expect((await H("POST", createG, "/api/v1/garments", { cookie: A, body: { ...base, id: "bad id!" } })).status).toBe(400);
    expect((await H("POST", createG, "/api/v1/garments", { cookie: A, body: { ...base, id: "ZT-GX", rentalPrice: -5 } })).status).toBe(400);
    expect((await H("POST", createG, "/api/v1/garments", { cookie: A, body: { ...base, id: "ZT-GX", rentalPrice: 10.5 } })).status).toBe(400);
  });
  it("price edit changes the value and writes an audit row with before/after", async () => {
    const r = await H("PATCH", patchG, "/api/v1/garments/ZT-GC", { cookie: A, params: { id: "ZT-GC" }, body: { rentalPrice: 2500 } });
    expect(r.status).toBe(200);
    expect(r.data.garment.rentalPrice).toBe(2500);
    const a = await db().execute("SELECT before, after FROM audit_log WHERE action='garment.price' AND entity_id='ZT-GC'");
    expect(JSON.parse(String(a.rows[0].before)).rental).toBe(2000);
    expect(JSON.parse(String(a.rows[0].after)).rental).toBe(2500);
  });
  it("optional fields can be cleared; hidden costumes leave the list and are owner-visible via hidden=1; restore works", async () => {
    const patch = (cookie: string, id: string, body: object) => H("PATCH", patchG, `/api/v1/garments/${id}`, { cookie, params: { id }, body });
    expect((await patch(A, "ZT-GB", { colour: "Navy", notes: "ZT note" })).data.garment).toMatchObject({ colour: "Navy", notes: "ZT note" });
    const cleared = await patch(A, "ZT-GB", { colour: "", notes: "" });
    expect(cleared.status).toBe(200);
    expect(cleared.data.garment.colour ?? null).toBeNull();
    expect(cleared.data.garment.notes ?? null).toBeNull();
    expect(cleared.data.garment.name).toBe("Zt Blue Sherwani"); // untouched fields stay
    expect((await patch(A, "ZT-GB", { active: false })).status).toBe(200);
    const vis = (cookie: string, q: string) => H("GET", listG, `/api/v1/garments?q=Zt${q}`, { cookie });
    expect((await vis(A, "")).data.garments.map((g: any) => g.id)).not.toContain("ZT-GB");
    expect((await vis(A, "&hidden=1")).data.garments.map((g: any) => g.id)).toEqual(["ZT-GB"]);
    expect((await vis(S, "&hidden=1")).data.garments.map((g: any) => g.id)).not.toContain("ZT-GB"); // staff never see hidden
    expect((await patch(A, "ZT-GB", { active: true })).status).toBe(200);
    expect((await vis(A, "")).data.garments.map((g: any) => g.id)).toContain("ZT-GB");
  });
  it("delete: owner only, only when never booked / never in laundry; photos go with it", async () => {
    const mk = (id: string) => H("POST", createG, "/api/v1/garments", { cookie: A, body: { id, name: "Zt Del", category: "Party Gown", size: "M", rack: "Rack Z-1", rentalPrice: 900, securityDeposit: 100 } });
    await mk("ZT-DL1"); await mk("ZT-DL2");
    await db().execute({ sql: "INSERT INTO photos(id,garment_id,kind,object_key,created_by) VALUES ('ZT-DLP','ZT-DL1','MAIN','k/zt-dl','ZT-A1')", args: [] });
    const del = (cookie: string, id: string) => H("DELETE", delG, `/api/v1/garments/${id}`, { cookie, params: { id }, headers: MC });
    expect((await del(S, "ZT-DL1")).status).toBe(403);
    expect((await del(A, "ZT-NOPE")).status).toBe(404);
    expect((await del(A, "ZT-DL1")).status).toBe(200);
    expect((await db().execute("SELECT 1 FROM garments WHERE id='ZT-DL1'")).rows).toHaveLength(0);
    expect((await db().execute("SELECT 1 FROM photos WHERE garment_id='ZT-DL1'")).rows).toHaveLength(0);
    await db().execute("INSERT OR IGNORE INTO customers(id,name,phone) VALUES ('ZT-C9','Test Cust9','0000000009')");
    await db().execute("INSERT INTO bookings(id,customer_id,event_name,event_date,pickup_date,return_due_date,rental_total,deposit_total,created_by) VALUES ('ZT-DLB','ZT-C9','T','2030-03-12','2030-03-10','2030-03-12',0,0,'ZT-A1')");
    await addItem("ZT-DLB", "ZT-DL2", "2030-03-10", "2030-03-12", 0);
    expect((await del(A, "ZT-DL2")).status).toBe(422); // has booking history -> must hide instead
    expect((await db().execute("SELECT 1 FROM garments WHERE id='ZT-DL2'")).rows).toHaveLength(1);
  });
  it("customer delete: owner only, refused when they have bookings", async () => {
    const mk = (n: string, ph: string) => H("POST", createC, "/api/v1/customers", { cookie: A, body: { name: n, phone: ph } });
    const a = (await mk("Zt Del Cust", "9000011111")).data.customer.id as string;
    const b = (await mk("Zt Keep Cust", "9000022222")).data.customer.id as string;
    await db().execute({ sql: "INSERT INTO bookings(id,customer_id,event_name,event_date,pickup_date,return_due_date,rental_total,deposit_total,created_by) VALUES ('ZT-DCB',?,'T','2030-04-12','2030-04-10','2030-04-12',0,0,'ZT-A1')", args: [b] });
    const del = (cookie: string, id: string) => H("DELETE", delC, `/api/v1/customers/${id}`, { cookie, params: { id }, headers: MC });
    expect((await del(S, a)).status).toBe(403);
    expect((await del(A, b)).status).toBe(422);
    expect((await del(A, a)).status).toBe(200);
    expect((await del(A, a)).status).toBe(404);
  });
  it("staff can fix descriptive details but not code/prices/hide; new categories are accepted as typed", async () => {
    const patch = (body: object) => H("PATCH", patchG, "/api/v1/garments/ZT-GA", { cookie: S, params: { id: "ZT-GA" }, body });
    const ok = await patch({ name: "Zt Red Lehenga v2", category: "Custom Saree", colour: "Maroon" });
    expect(ok.status).toBe(200);
    expect(ok.data.garment).toMatchObject({ name: "Zt Red Lehenga v2", category: "Custom Saree", colour: "Maroon" });
    for (const body of [{ newId: "ZT-GZZ" }, { rentalPrice: 1 }, { securityDeposit: 1 }, { purchaseCost: 1 }, { active: false }])
      expect((await patch(body)).status).toBe(403);
  });
  it("owner can change code + name: history, photos and care move with it; staff cannot; clashes and open bookings are refused", async () => {
    const mk = (id: string) => H("POST", createG, "/api/v1/garments", { cookie: A, body: { id, name: "Zt Rename", category: "Party Gown", size: "M", rack: "Rack Z-1", rentalPrice: 900, securityDeposit: 100 } });
    expect((await mk("ZT-RN1")).status).toBe(201);
    expect((await mk("ZT-RN2")).status).toBe(201);
    await db().execute("INSERT OR IGNORE INTO customers(id,name,phone) VALUES ('ZT-C9','Test Cust9','0000000009')");
    await db().execute("INSERT INTO bookings(id,customer_id,event_name,event_date,pickup_date,return_due_date,rental_total,deposit_total,created_by) VALUES ('ZT-RNB','ZT-C9','T','2030-01-12','2030-01-10','2030-01-12',0,0,'ZT-A1')");
    await addItem("ZT-RNB", "ZT-RN1", "2030-01-10", "2030-01-12", 0);
    await db().execute({ sql: "INSERT INTO photos(id,garment_id,kind,object_key,created_by) VALUES ('ZT-RNP','ZT-RN1','MAIN','k/zt-rn','ZT-A1')", args: [] });
    const patch = (cookie: string, id: string, body: object) => H("PATCH", patchG, `/api/v1/garments/${id}`, { cookie, params: { id }, body });
    expect((await patch(S, "ZT-RN1", { newId: "ZT-RN9" })).status).toBe(403);
    expect((await patch(A, "ZT-RN1", { newId: "ZT-RN2" })).status).toBe(422); // code already used
    expect((await patch(A, "ZT-RN1", { newId: "bad code!" })).status).toBe(400);
    const r = await patch(A, "ZT-RN1", { newId: "zt-rn9", name: "Zt Renamed" });
    expect(r.status).toBe(200);
    expect(r.data.garment).toMatchObject({ id: "ZT-RN9", name: "Zt Renamed" });
    expect((await db().execute("SELECT 1 FROM garments WHERE id='ZT-RN1'")).rows).toHaveLength(0);
    expect((await db().execute("SELECT 1 FROM booking_items WHERE garment_id='ZT-RN9' AND booking_id='ZT-RNB'")).rows).toHaveLength(1);
    expect((await db().execute("SELECT 1 FROM photos WHERE garment_id='ZT-RN9'")).rows).toHaveLength(1);
    await addItem("ZT-RNB", "ZT-RN9", "2030-02-10", "2030-02-12", 1);
    expect((await patch(A, "ZT-RN9", { newId: "ZT-RN8" })).status).toBe(422); // active booking blocks a code change
    expect((await patch(A, "ZT-RN9", { name: "Zt Still Editable" })).status).toBe(200); // other edits still fine
  });
});

describe("garments: location + status", () => {
  it("staff can move rack/shelf", async () => {
    const r = await H("PATCH", locG, "/api/v1/garments/ZT-GB/location", { cookie: S, params: { id: "ZT-GB" }, body: { rack: "Rack B-07", shelf: "Shelf 2" } });
    expect(r.status).toBe(200);
    expect(r.data.garment).toMatchObject({ rack: "Rack B-07", shelf: "Shelf 2" });
  });
  it("transitions: AVAILABLE→OUT_ON_RENT blocked (422); →DAMAGED ok; staff cannot retire; admin can", async () => {
    const st = (cookie: string, status: string) => H("PATCH", statG, "/api/v1/garments/ZT-GB/status", { cookie, params: { id: "ZT-GB" }, body: { status } });
    expect((await st(S, "OUT_ON_RENT")).status).toBe(422);
    expect((await st(S, "DAMAGED_REPAIR")).status).toBe(200);
    expect((await st(S, "UNAVAILABLE")).status).toBe(403); // legal transition, but only admin may retire
    expect((await st(A, "UNAVAILABLE")).status).toBe(200);
    expect((await st(S, "AVAILABLE")).status).toBe(403);
    expect((await st(A, "AVAILABLE")).status).toBe(200);
  });
});

describe("garments: availability", () => {
  beforeAll(async () => {
    await mkUser("ZT-U1", "zt_u1", "admin");
    await db().execute("INSERT INTO customers(id,name,phone) VALUES ('ZT-C1','Test Cust','0000000001')");
    await addBooking("ZT-B1", "2027-03-10", "2027-03-12");
    await addItem("ZT-B1", "ZT-GA", "2027-03-10", "2027-03-12");
  });
  it("availableFrom/To hides garments held in the window incl. buffer days", async () => {
    const ids = async (from: string, to: string) =>
      (await H("GET", listG, `/api/v1/garments?q=Zt&availableFrom=${from}&availableTo=${to}`, { cookie: S })).data.garments.map((g: any) => g.id);
    expect(await ids("2027-03-11", "2027-03-11")).not.toContain("ZT-GA");
    expect(await ids("2027-03-13", "2027-03-14")).not.toContain("ZT-GA"); // buffer day
    expect(await ids("2027-03-14", "2027-03-15")).toContain("ZT-GA");
    expect(await ids("2027-03-11", "2027-03-11")).toContain("ZT-GB");
  });
  it("nextBooking appears on list + detail", async () => {
    const r = await H("GET", listG, "/api/v1/garments?q=ZT-GA", { cookie: S });
    expect(r.data.garments[0].nextBooking).toMatchObject({ bookingId: "ZT-B1", from: "2027-03-10", to: "2027-03-12", customerName: "Test Cust" });
  });
  it("matrix endpoint returns busy ranges; validates window", async () => {
    const r = await H("GET", availG, "/api/v1/garments/availability?from=2027-03-01&to=2027-03-31", { cookie: S });
    expect(r.status).toBe(200);
    expect(r.data.rows.find((x: any) => x.garmentId === "ZT-GA").busy).toEqual([{ bookingId: "ZT-B1", from: "2027-03-10", to: "2027-03-12", status: "CONFIRMED" }]);
    expect((await H("GET", availG, "/api/v1/garments/availability?from=2027-03-01", { cookie: S })).status).toBe(400);
    expect((await H("GET", availG, "/api/v1/garments/availability?from=2027-01-01&to=2027-12-31", { cookie: S })).status).toBe(400);
  });
});

describe("customers", () => {
  let id = "";
  it("create, then same phone upserts the same customer (no duplicate)", async () => {
    const a = await H("POST", createC, "/api/v1/customers", { cookie: S, body: { name: "Zt Anita", phone: "+91 90000 11111", city: "Bargarh" } });
    expect(a.status).toBe(201);
    id = a.data.customer.id;
    expect(id).toMatch(/^CUST-\d{4}$/);
    expect(a.data.customer.phone).toBe("9000011111");
    const b = await H("POST", createC, "/api/v1/customers", { cookie: S, body: { name: "Zt Anita", phone: "9000011111", address: "Main Rd" } });
    expect(b.data.customer.id).toBe(id);
    expect(b.data.customer.address).toBe("Main Rd");
    expect(b.data.customer.city).toBe("Bargarh"); // earlier field kept
    await db().execute({ sql: "UPDATE customers SET id='ZT-CA' WHERE id=?", args: [id] }); // so cleanup removes it
    id = "ZT-CA";
  });
  it("size: saved, kept when blank later, fills blank only by phone match, updated by id, too long → 400", async () => {
    const r = await H("PATCH", patchC, "/api/v1/customers/ZT-CA", { cookie: S, params: { id }, body: { size: "L" } });
    expect(r.data.customer.size).toBe("L");
    const again = await H("POST", createC, "/api/v1/customers", { cookie: S, body: { name: "Zt Anita", phone: "9000011111", size: "XXL" } });
    expect(again.data.customer.size).toBe("L"); // phone match only fills blanks
    const keep = await H("PATCH", patchC, "/api/v1/customers/ZT-CA", { cookie: S, params: { id }, body: { notes: "x" } });
    expect(keep.data.customer.size).toBe("L");
    const upd = await H("PATCH", patchC, "/api/v1/customers/ZT-CA", { cookie: S, params: { id }, body: { size: "Blouse 36" } });
    expect(upd.data.customer.size).toBe("Blouse 36");
    expect((await H("PATCH", patchC, "/api/v1/customers/ZT-CA", { cookie: S, params: { id }, body: { size: "x".repeat(31) } })).status).toBe(400);
  });
  it("validation: bad phone → 400; new customer without name → 400", async () => {
    expect((await H("POST", createC, "/api/v1/customers", { cookie: S, body: { name: "X", phone: "12345" } })).status).toBe(400);
    expect((await H("POST", createC, "/api/v1/customers", { cookie: S, body: { phone: "9000022222" } })).status).toBe(400);
  });
  it("search by phone fragment and name", async () => {
    expect((await H("GET", listC, "/api/v1/customers?q=00011", { cookie: S })).data.customers.map((c: any) => c.id)).toContain("ZT-CA");
    expect((await H("GET", listC, "/api/v1/customers?q=anita", { cookie: S })).data.customers.map((c: any) => c.id)).toContain("ZT-CA");
  });
  it("derived totals: active rental, deposit held, spent (admin only)", async () => {
    await db().execute("INSERT INTO bookings(id,customer_id,event_name,event_date,pickup_date,return_due_date,status,rental_total,deposit_total,created_by) VALUES ('ZT-B9','ZT-CA','E','2027-05-02','2027-05-01','2027-05-03','OUT_ON_RENT',5000,3000,'ZT-A1')");
    await db().execute("INSERT INTO payments(booking_id,kind,amount,mode,paid_on,recorded_by) VALUES ('ZT-B9','ADVANCE',2000,'CASH','2027-05-01','ZT-A1'),('ZT-B9','BALANCE',6000,'UPI','2027-05-01','ZT-A1'),('ZT-B9','REFUND',500,'CASH','2027-05-02','ZT-A1')");
    const s = await H("GET", getC, "/api/v1/customers/ZT-CA", { cookie: S, params: { id } });
    const a = await H("GET", getC, "/api/v1/customers/ZT-CA", { cookie: A, params: { id } });
    expect(s.data.customer).toMatchObject({ totalBookings: 1, activeRentals: 1, depositsHeld: 3000 });
    expect(s.data.customer.totalSpent).toBeUndefined();
    expect(a.data.customer.totalSpent).toBe(7500 - 3000); // the ₹3,000 deposit still held is the customer's money, not spent
    // a confirmed booking that already took its deposit: held, and not "spent" either
    await db().execute("INSERT INTO bookings(id,customer_id,event_name,event_date,pickup_date,return_due_date,status,rental_total,deposit_total,created_by) VALUES ('ZT-B10','ZT-CA','E','2027-06-02','2027-06-01','2027-06-03','CONFIRMED',2000,2000,'ZT-A1')");
    await db().execute("INSERT INTO payments(booking_id,kind,amount,mode,paid_on,recorded_by) VALUES ('ZT-B10','ADVANCE',500,'CASH','2027-05-02','ZT-A1'),('ZT-B10','DEPOSIT',2000,'CASH','2027-05-02','ZT-A1')");
    const a2 = await H("GET", getC, "/api/v1/customers/ZT-CA", { cookie: A, params: { id } });
    expect(a2.data.customer).toMatchObject({ depositsHeld: 5000, totalSpent: 4500 + 500 });
  });
  it("patch updates fields; changing phone to another customer's → 422", async () => {
    await H("POST", createC, "/api/v1/customers", { cookie: S, body: { name: "Zt Other", phone: "9000033333" } });
    const r = await H("PATCH", patchC, "/api/v1/customers/ZT-CA", { cookie: S, params: { id }, body: { notes: "VIP" } });
    expect(r.data.customer.notes).toBe("VIP");
    const clash = await H("PATCH", patchC, "/api/v1/customers/ZT-CA", { cookie: S, params: { id }, body: { phone: "9000033333" } });
    expect(clash.status).toBe(422);
    await db().execute("UPDATE customers SET id='ZT-CB' WHERE phone='9000033333'");
  });
  it("unauthenticated → 401", async () => {
    expect((await H("GET", listC, "/api/v1/customers")).status).toBe(401);
  });
});
