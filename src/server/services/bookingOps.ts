import type { BookingDto, ConflictInfo, QuoteResponse, SessionUser } from "@/types/api";
import { audit } from "../audit";
import { db, tx, type Exec } from "../db";
import { fail, isConflictError } from "../http";
import { nextCounter, pad, todayIST } from "../ids";
import { daysBetween, defaultPlan, quote, rentalDays, rentFromPlan, type RentPlan, type RentRules } from "../pricing";
import { PAY_MODES, date as optDate, int, obj, reqDate, reqInt, reqOneOf, str, strArray } from "../validate";
import { parseCustomer, upsertCustomer } from "./customers";
import { conflictError, findConflicts, getBookingDto, getRentRules } from "./bookings";
import { closedOn } from "./cash";
import type { Row } from "@tursodatabase/serverless/compat";

export const MAX_DAYS = 30;
const MAX_GARMENTS = 20;
const NOT_BOOKABLE = ["DAMAGED_REPAIR", "UNAVAILABLE"];

export interface DatesAndCart {
  garmentIds: string[];
  pickupDate: string;
  returnDueDate: string;
  dryCleanCharge: number;
  transitCharge: number;
  /** rent plan per costume typed in the quote (id -> any of baseRent / includedDays / extraPerDay); missing parts use the shop's starting values */
  rentPlans: Record<string, PlanInput>;
  /** security deposit per costume for this booking (id -> rupees); a costume not listed uses the deposit set in Inventory */
  deposits: Record<string, number>;
}

/** What the quote may send per costume: the extra-day charge as rupees per day OR as % of the rent (not both). */
export type PlanInput = Partial<RentPlan> & { extraPercent?: number };

export const MAX_RENT = 1_000_000;

/** Staff or owner: rent, days covered and extra-day charge of a costume can be set for this booking only (discount, special price, long rental). */
function parseRentPlans(b: Record<string, unknown>, garmentIds: string[]): Record<string, PlanInput> {
  const o = obj(b, "rentPlans", true);
  if (!o) return {};
  const out: Record<string, PlanInput> = {};
  for (const [k, v] of Object.entries(o)) {
    const id = k.toUpperCase();
    if (!garmentIds.includes(id)) fail("VALIDATION", `rentPlans: ${k} is not in this booking`, { field: "rentPlans" });
    if (!v || typeof v !== "object" || Array.isArray(v)) fail("VALIDATION", `rentPlans.${k}: must be an object`, { field: "rentPlans" });
    const plan = obj(o, k)!;
    const p: PlanInput = {};
    const baseRent = int(plan, "baseRent", { optional: true, max: MAX_RENT });
    const includedDays = int(plan, "includedDays", { optional: true, min: 1, max: MAX_DAYS });
    const extraPerDay = int(plan, "extraPerDay", { optional: true, max: MAX_RENT });
    if (baseRent !== undefined) p.baseRent = baseRent;
    if (includedDays !== undefined) p.includedDays = includedDays;
    const extraPercent = int(plan, "extraPercent", { optional: true, max: 100 });
    if (extraPerDay !== undefined && extraPercent !== undefined) fail("VALIDATION", `rentPlans.${k}: give the extra day charge in rupees or in percent, not both`, { field: "rentPlans" });
    if (extraPerDay !== undefined) p.extraPerDay = extraPerDay;
    if (extraPercent !== undefined) p.extraPercent = extraPercent;
    if (Object.keys(p).length) out[id] = p;
  }
  return out;
}

/** Staff or owner: the deposit of a costume can be corrected while booking (a different deposit for this customer). */
function parseDeposits(b: Record<string, unknown>, garmentIds: string[]): Record<string, number> {
  const o = obj(b, "deposits", true);
  const out: Record<string, number> = {};
  for (const [k] of Object.entries(o ?? {})) {
    const id = k.toUpperCase();
    if (!garmentIds.includes(id)) fail("VALIDATION", `deposits: ${k} is not in this booking`, { field: "deposits" });
    out[id] = int(o!, k, { max: MAX_RENT })!;
  }
  return out;
}

export function parseCart(b: Record<string, unknown>): DatesAndCart {
  const garmentIds = strArray(b, "garmentIds", { min: 1, max: MAX_GARMENTS }).map((s) => s.toUpperCase());
  const pickupDate = reqDate(b, "pickupDate");
  const returnDueDate = reqDate(b, "returnDueDate");
  if (returnDueDate < pickupDate) fail("VALIDATION", "The return date cannot be before the pickup date.", { field: "returnDueDate" });
  if (daysBetween(pickupDate, returnDueDate) + 1 > MAX_DAYS) fail("VALIDATION", `Rental cannot be longer than ${MAX_DAYS} days`, { field: "returnDueDate" });
  return {
    garmentIds,
    pickupDate,
    returnDueDate,
    dryCleanCharge: int(b, "dryCleanCharge", { optional: true, max: 1_000_000 }) ?? 0,
    transitCharge: int(b, "transitCharge", { optional: true, max: 1_000_000 }) ?? 0,
    rentPlans: parseRentPlans(b, garmentIds),
    deposits: parseDeposits(b, garmentIds),
  };
}

/** Load garments with prices FROM THE DB (client prices are never used) and check they can be booked. */
export async function loadBookableGarments(x: Exec, ids: string[]): Promise<Row[]> {
  const r = await x.execute({
    sql: `SELECT id,name,rental_price,security_deposit,status,active FROM garments WHERE id IN (${ids.map(() => "?").join(",")})`,
    args: ids,
  });
  const byId = new Map(r.rows.map((g) => [String(g.id), g]));
  const missing = ids.filter((id) => !byId.has(id) || !Number(byId.get(id)!.active));
  if (missing.length) fail("NOT_FOUND", `Garment not found: ${missing.join(", ")}`, { garmentIds: missing });
  const blocked = ids.filter((id) => NOT_BOOKABLE.includes(String(byId.get(id)!.status)));
  if (blocked.length)
    fail("RULE", `Cannot be booked right now: ${blocked.map((id) => `${id} (${String(byId.get(id)!.status)})`).join(", ")}`, { garmentIds: blocked });
  return ids.map((id) => byId.get(id)!);
}

/** Rent per costume for this many days. Every part comes from the DB price + the shop's starting values unless the quote set it (client prices are never trusted blindly: all parts are validated). */
function priceItems(garments: Row[], days: number, rules: RentRules, plans: Record<string, PlanInput> = {}, deposits: Record<string, number> = {}) {
  return garments.map((g) => {
    const id = String(g.id);
    const listed = Number(g.rental_price);
    const dflt = defaultPlan(listed, rules);
    const given = plans[id] ?? {};
    const baseRent = given.baseRent ?? listed;
    // an extra-day charge the quote did not set follows the rent actually used (20 % of Rs 3000, not of the listed Rs 4900)
    const plan: RentPlan = {
      baseRent,
      includedDays: given.includedDays ?? dflt.includedDays,
      extraPerDay: given.extraPerDay ?? (given.extraPercent !== undefined ? Math.round((baseRent * given.extraPercent) / 100) : defaultPlan(baseRent, rules).extraPerDay),
    };
    const standard = rentFromPlan(dflt, days);
    const total = rentFromPlan(plan, days);
    const listedDeposit = Number(g.security_deposit);
    return { id, name: String(g.name), listed, plan, standard, rentalPrice: total, listedDeposit, securityDeposit: deposits[id] ?? listedDeposit };
  });
}

export async function quoteBooking(b: Record<string, unknown>): Promise<QuoteResponse> {
  const cart = parseCart(b);
  const advance = int(b, "advance", { optional: true, max: 10_000_000 }) ?? 0;
  const depositReceived = int(b, "depositReceived", { optional: true, max: 10_000_000 }) ?? 0;
  const garments = await loadBookableGarments(db(), cart.garmentIds);
  const rules = await getRentRules(db());
  const days = rentalDays(cart.pickupDate, cart.returnDueDate);
  const priced = priceItems(garments, days, rules, cart.rentPlans, cart.deposits);
  const q = quote({
    items: priced,
    dryCleanCharge: cart.dryCleanCharge,
    transitCharge: cart.transitCharge,
    paymentsIn: advance + depositReceived,
  });
  const standardRent = priced.reduce((s, i) => s + i.standard, 0);
  const conflicts = await findConflicts(db(), cart.garmentIds, cart.pickupDate, cart.returnDueDate);
  return {
    ...q, advance, depositReceived, conflicts,
    days, includedDays: rules.includedDays, extraDayPercent: rules.extraDayPercent,
    standardRentTotal: standardRent,
    items: priced.map((i) => ({
      garmentId: i.id, name: i.name, listedRent: i.listed, baseRent: i.plan.baseRent, includedDays: i.plan.includedDays,
      extraPerDay: i.plan.extraPerDay, extraDays: Math.max(0, days - i.plan.includedDays), total: i.rentalPrice, standardTotal: i.standard,
      listedDeposit: i.listedDeposit, deposit: i.securityDeposit,
    })),
  };
}

export async function createBooking(user: SessionUser, b: Record<string, unknown>): Promise<BookingDto> {
  const cart = parseCart(b);
  const customer = parseCustomer(obj(b, "customer")!);
  const eventName = str(b, "eventName", { max: 150 })!;
  const eventDate = reqDate(b, "eventDate");
  const adv = obj(b, "advance")!;
  const advAmount = reqInt(adv, "amount", { max: 10_000_000 });
  const advMode = reqOneOf(adv, "mode", PAY_MODES);
  // security deposit handed over with the booking (recorded as its own DEPOSIT payment)
  const depReceived = int(b, "depositReceived", { optional: true, max: 10_000_000 }) ?? 0;
  const notes = str(b, "notes", { optional: true, max: 1000 }) ?? null;
  const today = todayIST();
  // memo only: the day the customer handed the money over (e.g. paid on phone/cash a few days ago). Never used in any calculation; paid_on stays today.
  const receivedOn = optDate(b, "receivedOn", true);
  if (receivedOn && receivedOn > today) fail("VALIDATION", "The 'received on' date cannot be in the future.", { field: "receivedOn" });
  const onTxt = receivedOn && receivedOn !== today ? `, received on ${receivedOn}` : "";
  if (cart.pickupDate < today) fail("VALIDATION", "The pickup date cannot be in the past.", { field: "pickupDate" });

  let id: string;
  try {
    id = await tx(async (x) => {
      const garments = await loadBookableGarments(x, cart.garmentIds);
      const rules = await getRentRules(x);
      const items = priceItems(garments, rentalDays(cart.pickupDate, cart.returnDueDate), rules, cart.rentPlans, cart.deposits);
      const q = quote({ items, dryCleanCharge: cart.dryCleanCharge, transitCharge: cart.transitCharge });
      if (depReceived > q.depositTotal) fail("RULE", `Security deposit received ₹${depReceived} is more than the deposit ₹${q.depositTotal}`, { field: "depositReceived" });
      if (advAmount + depReceived > q.grandTotal) fail("RULE", `Advance ₹${advAmount} + deposit ₹${depReceived} is more than the total ₹${q.grandTotal}`, { field: "advance.amount" });
      const customerId = await upsertCustomer(x, customer);
      const year = today.slice(0, 4);
      const bookingId = `BF-BK-${year}-${pad(await nextCounter(x, `booking-${year}`), 3)}`;
      await x.execute({
        sql: `INSERT INTO bookings(id,customer_id,event_name,event_date,pickup_date,return_due_date,rental_total,deposit_total,dry_clean_charge,transit_charge,deposit_status,notes,created_by)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        args: [bookingId, customerId, eventName, eventDate, cart.pickupDate, cart.returnDueDate, q.rentalTotal, q.depositTotal, q.dryCleanCharge, q.transitCharge,
          q.depositTotal === 0 ? "NOT_COLLECTED" : "HELD", notes, user.id],
      });
      for (const [i, g] of garments.entries()) {
        // the trigger raises GARMENT_CONFLICT here if another active booking overlaps (the real double-booking guard)
        await x.execute({
          sql: "INSERT INTO booking_items(booking_id,garment_id,rental_price,security_deposit,pickup_date,return_due_date,base_rent,included_days,extra_per_day) VALUES (?,?,?,?,?,?,?,?,?)",
          args: [bookingId, String(g.id), items[i].rentalPrice, items[i].securityDeposit, cart.pickupDate, cart.returnDueDate, items[i].plan.baseRent, items[i].plan.includedDays, items[i].plan.extraPerDay],
        });
      }
      
      const depositsDiffer = items.filter((i) => i.securityDeposit !== i.listedDeposit);
      const custom = items.filter((i) => i.rentalPrice !== i.standard);
      if (custom.length)
        await audit(x, user.id, "booking.rent_override", "booking", bookingId,
          Object.fromEntries(custom.map((i) => [i.id, i.standard])), Object.fromEntries(custom.map((i) => [i.id, { total: i.rentalPrice, ...i.plan }])));
      if (depositsDiffer.length)
        await audit(x, user.id, "booking.deposit_override", "booking", bookingId, Object.fromEntries(depositsDiffer.map((i) => [i.id, i.listedDeposit])), Object.fromEntries(depositsDiffer.map((i) => [i.id, i.securityDeposit])));
      if ((advAmount > 0 || depReceived > 0) && advMode === "CASH" && (await closedOn(x, today))) {
        fail("RULE", "Today's cash register is already closed. Re-open cash closing to record new cash payments.");
      }
      if (advAmount > 0)
        await x.execute({
          sql: "INSERT INTO payments(booking_id,kind,amount,mode,paid_on,note,recorded_by) VALUES (?,?,?,?,?,?,?)",
          args: [bookingId, "ADVANCE", advAmount, advMode, today, `Advance at booking${onTxt}`, user.id],
        });
      if (depReceived > 0)
        await x.execute({
          sql: "INSERT INTO payments(booking_id,kind,amount,mode,paid_on,note,recorded_by) VALUES (?,?,?,?,?,?,?)",
          args: [bookingId, "DEPOSIT", depReceived, advMode, today, `Security deposit at booking${onTxt}`, user.id],
        });
      return bookingId;
    });
  } catch (e) {
    if (isConflictError(e)) {
      const conflicts: ConflictInfo[] = await findConflicts(db(), cart.garmentIds, cart.pickupDate, cart.returnDueDate);
      throw conflictError(conflicts);
    }
    throw e;
  }
  return getBookingDto(id);
}
