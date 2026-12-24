import { DEFAULT_RENT_RULES, rentalDays, rentFromPlan, type RentRules } from "@/server/pricing";
import type { RentPlanInput } from "@/types/api";

/**
 * Billing worked out in the browser on every key press (no waiting for the network).
 * It uses the same functions as the server (`pricing.ts`), and the server checks again when the booking is saved.
 */
export type PlanEdit = { rent?: string; days?: string; extra?: string; unit?: "rs" | "pct" };

export interface BillingCostume { id: string; name: string; rentalPrice: number; securityDeposit: number }

export interface BillingInput {
  costumes: BillingCostume[];
  pickup: string;
  returnDue: string;
  /** false = the rent stays the same for any number of days; true = extra days are charged */
  extraOn: boolean;
  /** the shop's starting values (Settings): days the rent covers, extra-day % of rent */
  rules: RentRules;
  planEdits: Record<string, PlanEdit>;
  depositEdits: Record<string, string>;
  advance: number;
  depositReceived: number;
}

export interface BillingItem {
  id: string;
  name: string;
  listedRent: number;
  listedDeposit: number;
  baseRent: number;
  includedDays: number;
  extraPerDay: number;
  extraDays: number;
  extraTotal: number;
  /** rent + extra charge for this costume */
  total: number;
  deposit: number;
  unit: "rs" | "pct";
  /** % used when the unit is % (typed or the shop's starting value) */
  pct: number;
}

export interface Billing {
  days: number;
  items: BillingItem[];
  rentSum: number;
  extraSum: number;
  rentalTotal: number;
  depositTotal: number;
  grandTotal: number;
  advance: number;
  depositReceived: number;
  balanceDue: number;
  /** what is still to come in, split: the rent part and the refundable-deposit part (they add up to balanceDue) */
  rentDue: number;
  depositDue: number;
}

/** a whole number >= 0 from what was typed, or undefined when the box is empty / not valid */
export function whole(s: string | undefined): number | undefined {
  if (s === undefined || s.trim() === "") return undefined;
  const n = Number(s);
  return Number.isInteger(n) && n >= 0 ? n : undefined;
}

/** a box that was never touched uses the starting value; a box that was emptied means 0 */
const num = (s: string | undefined, fallback: number) => (s === undefined ? fallback : (whole(s) ?? 0));

export function calcBilling(i: BillingInput): Billing {
  const days = i.pickup && i.returnDue && i.returnDue >= i.pickup ? rentalDays(i.pickup, i.returnDue) : 0;
  const items: BillingItem[] = i.costumes.map((c) => {
    const e = i.planEdits[c.id] ?? {};
    const baseRent = num(e.rent, c.rentalPrice);
    const unit = e.unit ?? "rs";
    const pct = Math.min(100, num(e.extra, i.rules.extraDayPercent));
    const includedDays = Math.min(30, Math.max(1, whole(e.days) || i.rules.includedDays));
    const extraPerDay = !i.extraOn ? 0 : unit === "pct" ? Math.round((baseRent * pct) / 100) : num(e.extra, Math.round((baseRent * i.rules.extraDayPercent) / 100));
    const extraDays = i.extraOn ? Math.max(0, days - includedDays) : 0;
    const total = days > 0 ? rentFromPlan({ baseRent, includedDays, extraPerDay }, days) : baseRent;
    return {
      id: c.id, name: c.name, listedRent: c.rentalPrice, listedDeposit: c.securityDeposit, baseRent, includedDays, extraPerDay, extraDays,
      extraTotal: extraDays * extraPerDay, total, deposit: num(i.depositEdits[c.id], c.securityDeposit), unit, pct,
    };
  });
  const rentSum = items.reduce((s, x) => s + x.baseRent, 0);
  const extraSum = items.reduce((s, x) => s + x.extraTotal, 0);
  const rentalTotal = items.reduce((s, x) => s + x.total, 0);
  const depositTotal = items.reduce((s, x) => s + x.deposit, 0);
  const grandTotal = rentalTotal + depositTotal;
  const balanceDue = Math.max(0, grandTotal - i.advance - i.depositReceived);
  let rentDue = rentalTotal - i.advance;
  let depositDue = depositTotal - i.depositReceived;
  if (rentDue < 0) { depositDue += rentDue; rentDue = 0; } // advance bigger than the rent also covers part of the deposit
  if (depositDue < 0) { rentDue += depositDue; depositDue = 0; }
  return {
    days, items, rentSum, extraSum, rentalTotal, depositTotal, grandTotal, advance: i.advance, depositReceived: i.depositReceived, balanceDue,
    rentDue: Math.max(0, rentDue), depositDue: Math.max(0, depositDue),
  };
}

/** What is sent to the server: every number the screen shows is sent explicitly, so server and screen cannot differ. */
export function planPayload(i: BillingInput): Record<string, RentPlanInput> {
  const out: Record<string, RentPlanInput> = {};
  for (const c of i.costumes) {
    const e = i.planEdits[c.id] ?? {};
    const plan: RentPlanInput = {};
    const rent = num(e.rent, c.rentalPrice);
    if (e.rent !== undefined) plan.baseRent = rent;
    if (!i.extraOn) plan.extraPerDay = 0;
    else {
      plan.includedDays = Math.min(30, Math.max(1, whole(e.days) || i.rules.includedDays));
      if ((e.unit ?? "rs") === "pct") plan.extraPercent = Math.min(100, num(e.extra, i.rules.extraDayPercent));
      else plan.extraPerDay = num(e.extra, Math.round((rent * i.rules.extraDayPercent) / 100));
    }
    out[c.id] = plan;
  }
  return out;
}

export function depositPayload(i: BillingInput): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of i.costumes) {
    if (i.depositEdits[c.id] !== undefined) out[c.id] = num(i.depositEdits[c.id], c.securityDeposit);
  }
  return out;
}

export const START_RULES: RentRules = DEFAULT_RENT_RULES;
