import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { addDays } from "@/server/pricing";
import { todayIST } from "@/server/ids";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as createB } from "@/app/api/v1/bookings/route";
import { GET as getB } from "@/app/api/v1/bookings/[id]/route";
import { POST as pickup } from "@/app/api/v1/bookings/[id]/pickup/route";
import { POST as undo } from "@/app/api/v1/bookings/[id]/undo-pickup/route";
import { call, cleanup, cookieOf, mkUser } from "../helpers";

let A = "";
let S = "";
const H = (m: string, h: unknown, path: string, o: Parameters<typeof call>[3] = {}) => call(h as never, m, path, o);
const today = todayIST();
const due = addDays(today, 2);
const gstatus = async (id: string) => String((await db().execute({ sql: "SELECT status FROM garments WHERE id=?", args: [id] })).rows[0].status);

beforeAll(async () => {
  await cleanup();
  await mkUser("ZT-A1", "zt_admin", "admin");
  await mkUser("ZT-S1", "zt_staff", "staff");
  await db().execute({ sql: "INSERT INTO garments(id,name,category,size,rack,rental_price,security_deposit) VALUES ('ZT-UP1','Zt UP1','Lehenga','M','R-1',5000,3000)", args: [] });
  S = cookieOf(await H("POST", login, "/api/v1/auth/login", { body: { username: "zt_staff", password: "TestPass#1" } }));
  A = cookieOf(await H("POST", login, "/api/v1/auth/login", { body: { username: "zt_admin", password: "TestPass#1" } }));
});
afterAll(cleanup);

describe("undo handover (admin)", () => {
  it("confirmed booking cannot be undone; staff 403; admin reverses an out-on-rent booking, money stays", async () => {
    const c = await H("POST", createB, "/api/v1/bookings", {
      cookie: S,
      body: { customer: { name: "Zt Undo", phone: "7999300001" }, eventName: "E", eventDate: due, pickupDate: today, returnDueDate: due, garmentIds: ["ZT-UP1"], advance: { amount: 2000, mode: "CASH" } },
    });
    expect(c.status).toBe(201);
    const id = c.data.booking.id as string;
    const p = (cookie: string, body: unknown) => H("POST", undo, `/api/v1/bookings/${id}/undo-pickup`, { cookie, params: { id }, body });

    expect((await p(A, { reason: "x" })).status).toBe(422); // still CONFIRMED
    const rest = c.data.booking.balanceDue as number;
    expect((await H("POST", pickup, `/api/v1/bookings/${id}/pickup`, { cookie: S, params: { id }, body: { payments: [{ kind: "BALANCE", amount: rest, mode: "CASH" }] } })).status).toBe(200);
    expect(await gstatus("ZT-UP1")).toBe("OUT_ON_RENT");

    expect((await p(S, { reason: "x" })).status).toBe(403);
    expect((await p(A, {})).status).toBe(400); // reason required
    const r = await p(A, { reason: "tapped by mistake" });
    expect(r.status).toBe(200);
    expect(r.data.booking.status).toBe("CONFIRMED");
    expect(await gstatus("ZT-UP1")).toBe("AVAILABLE");
    const b = (await H("GET", getB, `/api/v1/bookings/${id}`, { cookie: S, params: { id } })).data.booking;
    expect(b.amountPaid).toBe(c.data.booking.grandTotal); // collected money untouched
    const a = await db().execute({ sql: "SELECT action FROM audit_log WHERE entity_id=? AND action='booking.undo_pickup'", args: [id] });
    expect(a.rows.length).toBe(1);
    // can be handed over again
    expect((await H("POST", pickup, `/api/v1/bookings/${id}/pickup`, { cookie: S, params: { id }, body: {} })).status).toBe(200);
  });
});
