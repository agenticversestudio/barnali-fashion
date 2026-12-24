import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as quote } from "@/app/api/v1/bookings/quote/route";
import { calcBilling, depositPayload, planPayload, type BillingInput, type PlanEdit } from "@/lib/billing";
import { call, cleanup, cookieOf, mkUser } from "../helpers";

// The browser works the amounts out itself (src/lib/billing.ts) and the server works them out again when saving.
// These two must never differ, so every combination below is asked of both.
let S = "";
const COSTUMES = [
  { id: "ZT-PA", name: "Zt Pa", rentalPrice: 4900, securityDeposit: 4000 },
  { id: "ZT-PB", name: "Zt Pb", rentalPrice: 3510, securityDeposit: 1500 },
];

beforeAll(async () => {
  await cleanup();
  await mkUser("ZT-S1", "zt_staff", "staff");
  await db().batch(
    COSTUMES.map((c) => `INSERT INTO garments(id,name,category,size,rack,rental_price,security_deposit,purchase_cost) VALUES ('${c.id}','${c.name}','Lehenga','M','A-1',${c.rentalPrice},${c.securityDeposit},20000)`),
    "write",
  );
  S = cookieOf(await call(login as never, "POST", "/api/v1/auth/login", { body: { username: "zt_staff", password: "TestPass#1" } }));
});
afterAll(cleanup);

const cases: { name: string; extraOn: boolean; edits: Record<string, PlanEdit>; dep: Record<string, string>; ret: string }[] = [
  { name: "off, 1 day", extraOn: false, edits: {}, dep: {}, ret: "2031-03-10" },
  { name: "off, 9 days (rent never grows)", extraOn: false, edits: {}, dep: {}, ret: "2031-03-18" },
  { name: "on, shop defaults, 7 days", extraOn: true, edits: {}, dep: {}, ret: "2031-03-16" },
  { name: "on, rent typed 3500, 4 extra days of 700", extraOn: true, edits: { "ZT-PA": { rent: "3500", days: "3", extra: "700" } }, dep: {}, ret: "2031-03-17" },
  { name: "on, percent 15 of an odd rent", extraOn: true, edits: { "ZT-PB": { extra: "15", unit: "pct" } }, dep: {}, ret: "2031-03-19" },
  { name: "on, rent 4333 at 20% (rounding)", extraOn: true, edits: { "ZT-PA": { rent: "4333", unit: "pct", extra: "20", days: "2" } }, dep: {}, ret: "2031-03-14" },
  { name: "on, emptied boxes mean 0", extraOn: true, edits: { "ZT-PA": { rent: "", extra: "" } }, dep: { "ZT-PB": "" }, ret: "2031-03-15" },
  { name: "off, deposit changed", extraOn: false, edits: { "ZT-PB": { rent: "2999" } }, dep: { "ZT-PA": "2500", "ZT-PB": "0" }, ret: "2031-03-12" },
  { name: "on, covers 30 days", extraOn: true, edits: { "ZT-PA": { days: "30" } }, dep: {}, ret: "2031-04-05" },
];

describe("billing in the browser equals billing on the server", () => {
  for (const c of cases) {
    it(c.name, async () => {
      const inp: BillingInput = {
        costumes: COSTUMES, pickup: "2031-03-10", returnDue: c.ret, extraOn: c.extraOn,
        rules: { includedDays: 3, extraDayPercent: 20 }, planEdits: c.edits, depositEdits: c.dep, advance: 0, depositReceived: 0,
      };
      const r = await call(quote as never, "POST", "/api/v1/bookings/quote", {
        cookie: S,
        body: { garmentIds: COSTUMES.map((x) => x.id), pickupDate: inp.pickup, returnDueDate: inp.returnDue, rentPlans: planPayload(inp), deposits: depositPayload(inp) },
      });
      expect(r.status).toBe(200);
      // the browser's starting rules must be the shop's (Settings); if Settings differ in this database, compare with those
      const b = calcBilling({ ...inp, rules: { includedDays: r.data.includedDays, extraDayPercent: r.data.extraDayPercent } });
      const bd = calcBilling(inp);
      const sameRules = r.data.includedDays === 3 && r.data.extraDayPercent === 20;
      const mine = sameRules ? bd : b;
      expect(mine.rentalTotal).toBe(r.data.rentalTotal);
      expect(mine.depositTotal).toBe(r.data.depositTotal);
      expect(mine.grandTotal).toBe(r.data.grandTotal);
      expect(mine.days).toBe(r.data.days);
      if (!c.extraOn) expect(mine.extraSum).toBe(0);
    });
  }
  it("rent/deposit part of the amount still to collect adds up", () => {
    const inp: BillingInput = {
      costumes: COSTUMES.slice(0, 1), pickup: "2031-03-10", returnDue: "2031-03-12", extraOn: false,
      rules: { includedDays: 3, extraDayPercent: 20 }, planEdits: { "ZT-PA": { rent: "2000" } }, depositEdits: { "ZT-PA": "2000" }, advance: 500, depositReceived: 2000,
    };
    const b = calcBilling(inp);
    expect(b).toMatchObject({ rentalTotal: 2000, depositTotal: 2000, grandTotal: 4000, balanceDue: 1500, rentDue: 1500, depositDue: 0 });
    const big = calcBilling({ ...inp, advance: 2500, depositReceived: 1000 }); // advance larger than the rent also covers part of the deposit
    expect(big.balanceDue).toBe(500);
    expect(big.rentDue + big.depositDue).toBe(big.balanceDue);
  });
});
