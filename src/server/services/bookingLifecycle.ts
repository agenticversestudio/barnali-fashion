import type { BookingDto, NextAction, PayMode, ReturnResponse, SessionUser } from "@/types/api";
import { audit } from "../audit";
import { db, tx, type Exec } from "../db";
import { fail, isConflictError } from "../http";
import { nextCounter, pad, todayIST } from "../ids";
import { daysBetween, depositStatusAfter, lateDays, rentalDays, rentForDays, rentFromPlan, settle, type RentPlan } from "../pricing";
import { PAY_MODES, int, obj, reqDate, reqInt, reqOneOf, str, strArray } from "../validate";
import { MAX_DAYS } from "./bookingOps";
import { conflictError, findConflicts, getBookingDto, getBookingRow, getRentRules, getSetting, totalPaidIn } from "./bookings";
import { closedOn } from "./cash";

const grand = (r: { rental_total: unknown; deposit_total: unknown; dry_clean_charge: unknown; transit_charge: unknown }) =>
  Number(r.rental_total) + Number(r.deposit_total) + Number(r.dry_clean_charge) + Number(r.transit_charge);

async function linkPhotos(x: Exec, ids: string[], bookingId: string) {
  if (!ids.length) return;
  const r = await x.execute({ sql: `UPDATE photos SET booking_id=? WHERE id IN (${ids.map(() => "?").join(",")})`, args: [bookingId, ...ids] });
  if (r.rowsAffected !== ids.length) fail("RULE", "One or more photoIds do not exist", { field: "photoIds" });
}

async function bookingGarments(x: Exec, bookingId: string) {
  const r = await x.execute({
    sql: "SELECT g.id, g.name, g.status FROM booking_items bi JOIN garments g ON g.id = bi.garment_id WHERE bi.booking_id = ? ORDER BY bi.id",
    args: [bookingId],
  });
  return r.rows.map((g) => ({ id: String(g.id), name: String(g.name), status: String(g.status) }));
}

async function insertPayment(x: Exec, bookingId: string, kind: string, amount: number, mode: PayMode, note: string | null, userId: string) {
  if (mode === "CASH" && (await closedOn(x, todayIST()))) {
    fail("RULE", "Today's cash register is already closed. Re-open cash closing to record new cash payments.");
  }
  await x.execute({
    sql: "INSERT INTO payments(booking_id,kind,amount,mode,paid_on,note,recorded_by) VALUES (?,?,?,?,?,?,?)",
    args: [bookingId, kind, amount, mode, todayIST(), note, userId],
  });
}

// ---------------------------------------------------------------- pickup
export async function pickupBooking(user: SessionUser, id: string, b: Record<string, unknown>): Promise<BookingDto> {
  const condition = str(b, "handoverCondition", { optional: true, max: 500 }) ?? null;
  const photoIds = Array.isArray(b.photoIds) ? strArray(b, "photoIds", { max: 10 }) : [];
  const rawPayments = b.payments === undefined ? [] : b.payments;
  if (!Array.isArray(rawPayments) || rawPayments.length > 10) fail("VALIDATION", "payments: must be a short list", { field: "payments" });
  const payments = (rawPayments as unknown[]).map((p) => {
    const o = obj({ p }, "p")!;
    return {
      kind: reqOneOf(o, "kind", ["BALANCE", "DEPOSIT"] as const),
      amount: reqInt(o, "amount", { min: 1, max: 10_000_000 }),
      mode: reqOneOf(o, "mode", PAY_MODES),
      note: str(o, "note", { optional: true, max: 200 }) ?? null,
    };
  });
  let heldIds: string[] = [];
  let earlyFrom = "";
  let earlyDue = "";
  try {
  await tx(async (x) => {
    const row = await getBookingRow(id, x);
    if (row.status !== "CONFIRMED") fail("RULE", `Booking is ${row.status}; only a CONFIRMED booking can be handed over`);
    const garments = await bookingGarments(x, id);
    heldIds = garments.map((g) => g.id);
    // Early pickup: the customer collects before the booked pickup date. The booking's start moves to today so the return date
    // can never fall "before the pickup", and the database overlap trigger re-checks every garment for the longer window.
    const today = todayIST();
    if (today < String(row.pickup_date)) {
      earlyFrom = today;
      earlyDue = String(row.return_due_date);
      if (daysBetween(today, String(row.return_due_date)) + 1 > MAX_DAYS)
        fail("RULE", `Handing over this early would make the rental longer than ${MAX_DAYS} days. Ask the owner to reschedule the booking first.`);
      await x.execute({ sql: "UPDATE booking_items SET pickup_date=? WHERE booking_id=? AND active=1", args: [today, id] });
      await x.execute({ sql: "UPDATE bookings SET pickup_date=? WHERE id=?", args: [today, id] });
      await audit(x, user.id, "booking.early_pickup", "booking", id, { pickup: row.pickup_date }, { pickup: today });
    }
    const notReady = garments.filter((g) => g.status !== "AVAILABLE");
    if (notReady.length)
      fail("RULE", `Not ready to hand over: ${notReady.map((g) => `${g.name} (${g.id}) is ${g.status}`).join(", ")}`, { garmentIds: notReady.map((g) => g.id) });
    for (const p of payments) await insertPayment(x, id, p.kind, p.amount, p.mode, p.note, user.id);
    const paid = await totalPaidIn(x, id);
    const total = grand(row as never);
    if (paid > total) fail("RULE", `Collected ₹${paid} is more than the total ₹${total}`);
    if (paid < total) fail("RULE", `Collect ₹${total - paid} more before handing over (balance + deposit)`, { balanceDue: total - paid });
    await x.execute({
      sql: "UPDATE bookings SET status='OUT_ON_RENT', issued_by=?, handover_condition=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",
      args: [user.id, condition, id],
    });
    await x.execute({
      sql: `UPDATE garments SET status='OUT_ON_RENT', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id IN (${garments.map(() => "?").join(",")})`,
      args: garments.map((g) => g.id),
    });
    await linkPhotos(x, photoIds, id);
  });
  } catch (e) {
    if (isConflictError(e)) {
      const c = await findConflicts(db(), heldIds, earlyFrom, earlyDue, id).catch(() => []);
      const first = c[0];
      fail("RULE", first
        ? `Cannot hand over early: ${first.garmentId} is reserved by another booking (${first.heldBy}) from ${first.from}. Hand over on the booked pickup date instead.`
        : "Cannot hand over early: one of these outfits is reserved by another booking. Hand over on the booked pickup date instead.");
    }
    throw e;
  }
  return getBookingDto(id);
}

// ---------------------------------------------------------------- extra payments
export async function addPayment(user: SessionUser, id: string, b: Record<string, unknown>): Promise<BookingDto> {
  const kind = reqOneOf(b, "kind", ["BALANCE", "DEPOSIT", "EXTRA", "REFUND"] as const);
  const amount = reqInt(b, "amount", { min: 1, max: 10_000_000 });
  const mode = reqOneOf(b, "mode", PAY_MODES);
  const note = str(b, "note", { optional: true, max: 200 }) ?? null;
  await tx(async (x) => {
    const row = await getBookingRow(id, x);
    const status = String(row.status);
    if (kind === "REFUND") {
      // pay a deposit refund that was left pending at return (clears the "Deposit refund pending" alert)
      if (status !== "COMPLETED" || row.deposit_status !== "HELD" || Number(row.refund_amount) <= 0) fail("RULE", "No deposit refund is pending on this booking");
      if (amount !== Number(row.refund_amount)) fail("RULE", `The pending refund is exactly ₹${Number(row.refund_amount)}`, { remaining: Number(row.refund_amount) });
      await x.execute({ sql: "UPDATE bookings SET deposit_status=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?", args: [depositStatusAfter(Number(row.deposit_total), Number(row.refund_amount), true), id] });
    } else if (kind === "EXTRA") {
      if (status !== "COMPLETED") fail("RULE", "EXTRA payments are only for the extra amount owed after return");
      const extraPaid = Number((await x.execute({ sql: "SELECT COALESCE(SUM(amount),0) s FROM payments WHERE booking_id=? AND kind='EXTRA'", args: [id] })).rows[0].s);
      const remaining = Number(row.additional_due) - extraPaid;
      if (remaining <= 0) fail("RULE", "Nothing extra is owed on this booking");
      if (amount > remaining) fail("RULE", `Only ₹${remaining} is owed`, { remaining });
    } else {
      if (status !== "CONFIRMED" && status !== "OUT_ON_RENT") fail("RULE", `Cannot take ${kind} on a ${status} booking`);
      const remaining = grand(row as never) - (await totalPaidIn(x, id));
      if (amount > remaining) fail("RULE", `Only ₹${remaining} is still due`, { remaining });
    }
    await insertPayment(x, id, kind, amount, mode, note, user.id);
  });
  return getBookingDto(id);
}

// ---------------------------------------------------------------- return + settlement
const NEXT: readonly NextAction[] = ["AVAILABLE", "DRY_CLEAN", "REPAIR", "DAMAGED"];

export async function returnBooking(user: SessionUser, id: string, b: Record<string, unknown>): Promise<ReturnResponse> {
  // NOTE: lateFee / refund / deductions in the body are deliberately never read (AC3).
  const actual = reqDate(b, "actualReturnDate");
  const damage = reqInt(b, "damageCharge", { max: 10_000_000 });
  const cleaning = reqInt(b, "cleaningCharge", { max: 10_000_000 });
  const notes = str(b, "notes", { optional: true, max: 1000 }) ?? null;
  const photoIds = Array.isArray(b.photoIds) ? strArray(b, "photoIds", { max: 20 }) : [];
  if (!Array.isArray(b.items) || !b.items.length) fail("VALIDATION", "items: list every garment with what happens next", { field: "items" });
  const items = (b.items as unknown[]).map((it) => {
    const o = obj({ it }, "it")!;
    return {
      garmentId: String(str(o, "garmentId", { max: 40 })).toUpperCase(),
      next: reqOneOf(o, "nextAction", NEXT),
      vendor: str(o, "vendorName", { optional: true, max: 120 }),
      expected: o.expectedDate === undefined ? undefined : reqDate(o, "expectedDate"),
      cost: int(o, "cost", { optional: true, max: 10_000_000 }) ?? 0,
    };
  });
  // a non-object `refund` (e.g. a client-sent number) is ignored, never trusted
  const refundIn = b.refund && typeof b.refund === "object" && !Array.isArray(b.refund) ? (b.refund as Record<string, unknown>) : undefined;
  const pay = refundIn ? refundIn.pay === true : false;
  const refundMode = refundIn && pay ? reqOneOf(refundIn, "mode", ["CASH", "UPI", "BANK_TRANSFER"] as const) : "CASH";

  const settlement = await tx(async (x) => {
    const row = await getBookingRow(id, x);
    if (row.status !== "OUT_ON_RENT") fail("RULE", `Booking is ${row.status}; only a booking that is out on rent can be returned`);
    if (actual < String(row.pickup_date)) fail("VALIDATION", "The return date cannot be before the pickup date.", { field: "actualReturnDate" });
    if (actual > todayIST()) fail("VALIDATION", "The return date cannot be in the future. Use today or an earlier date.", { field: "actualReturnDate" });

    const garments = await bookingGarments(x, id);
    const ids = new Set(garments.map((g) => g.id));
    const sent = new Set(items.map((i) => i.garmentId));
    if (sent.size !== items.length || sent.size !== ids.size || [...sent].some((g) => !ids.has(g)))
      fail("VALIDATION", `items must list each garment of this booking exactly once: ${[...ids].join(", ")}`, { field: "items" });

    const pct = Number(await getSetting(x, "late_fee_percent", "15"));
    const days = lateDays(String(row.return_due_date), actual);
    const s = settle({ depositTotal: Number(row.deposit_total), rentalTotal: Number(row.rental_total), damage, cleaning, lateDays: days, latePercent: pct });
    const refundPaidNow = pay && s.refund > 0;
    const depositStatus = depositStatusAfter(Number(row.deposit_total), s.refund, refundPaidNow);

    await x.execute({
      sql: `UPDATE bookings SET status='COMPLETED', actual_return_date=?, damage_charge=?, cleaning_charge=?, late_days=?, late_fee=?, refund_amount=?,
              additional_due=?, deposit_status=?, return_notes=?, received_by=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`,
      args: [actual, damage, cleaning, days, s.lateFee, s.refund, s.additionalDue, depositStatus, notes, user.id, id],
    });
    await x.execute({ sql: "UPDATE booking_items SET active=0 WHERE booking_id=?", args: [id] }); // frees the dates
    if (refundPaidNow) await insertPayment(x, id, "REFUND", s.refund, refundMode as PayMode, "Deposit refund at return", user.id);

    const defaultVendor = await getSetting(x, "default_care_vendor", "");
    for (const it of items) {
      const status = it.next === "AVAILABLE" ? "AVAILABLE" : it.next === "DAMAGED" ? "DAMAGED_REPAIR" : "IN_CARE";
      await x.execute({ sql: "UPDATE garments SET status=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?", args: [status, it.garmentId] });
      if (it.next === "DRY_CLEAN" || it.next === "REPAIR") {
        const vendor = it.vendor || defaultVendor;
        if (!vendor) fail("VALIDATION", `Enter the vendor (dry cleaner or tailor) to send ${it.garmentId} for ${it.next === "DRY_CLEAN" ? "dry cleaning" : "repair"}.`, { field: "items" });
        const careId = `CARE-${pad(await nextCounter(x, "care"), 4)}`;
        await x.execute({
          sql: "INSERT INTO care_jobs(id,garment_id,booking_id,kind,vendor_name,out_date,expected_date,cost,created_by) VALUES (?,?,?,?,?,?,?,?,?)",
          args: [careId, it.garmentId, id, it.next, vendor, actual, it.expected ?? null, it.cost, user.id],
        });
      }
    }
    await linkPhotos(x, photoIds, id);
    return { lateDays: days, lateFee: s.lateFee, deductions: s.deductions, refund: s.refund, additionalDue: s.additionalDue, depositStatus };
  });
  return { booking: await getBookingDto(id), settlement };
}

// ---------------------------------------------------------------- undo handover (admin)
/**
 * Reverse a handover done by mistake: OUT_ON_RENT -> CONFIRMED, outfits back to AVAILABLE.
 * Money already collected stays on the booking (nothing is refunded here; use the normal flows for that).
 * Only while the outfits are still marked out on rent for THIS booking (nothing returned / sent to care since).
 */
export async function undoPickup(admin: SessionUser, id: string, b: Record<string, unknown>): Promise<BookingDto> {
  const reason = str(b, "reason", { max: 300 })!;
  await tx(async (x) => {
    const row = await getBookingRow(id, x);
    if (row.status !== "OUT_ON_RENT") fail("RULE", `Only a booking that is out on rent can be un-handed-over (this one is ${row.status})`);
    const garments = await bookingGarments(x, id);
    const odd = garments.filter((g) => g.status !== "OUT_ON_RENT");
    if (odd.length) fail("RULE", `Cannot undo: ${odd.map((g) => `${g.name} (${g.id}) is ${g.status}`).join(", ")}`);
    await x.execute({
      sql: "UPDATE bookings SET status='CONFIRMED', issued_by=NULL, handover_condition=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",
      args: [id],
    });
    await x.execute({
      sql: `UPDATE garments SET status='AVAILABLE', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id IN (${garments.map(() => "?").join(",")})`,
      args: garments.map((g) => g.id),
    });
    await audit(x, admin.id, "booking.undo_pickup", "booking", id, { status: "OUT_ON_RENT", issuedBy: row.issued_by }, { status: "CONFIRMED", reason });
  });
  return getBookingDto(id);
}

// ---------------------------------------------------------------- cancel (admin)
export async function cancelBooking(admin: SessionUser, id: string, b: Record<string, unknown>): Promise<BookingDto> {
  const reason = str(b, "reason", { optional: true, max: 300 });
  const ra = b.refundAdvance === undefined ? undefined : obj(b, "refundAdvance")!;
  const refund = ra ? { amount: reqInt(ra, "amount", { min: 0, max: 10_000_000 }), mode: reqOneOf(ra, "mode", PAY_MODES) } : undefined;
  // The security deposit is the customer's money, never the shop's: it always goes back in full.
  // `refundAdvance` is only the owner's decision about the RENT advance. `depositRefundMode` is how the deposit goes back (default: same as the advance refund, else cash).
  const depositMode = b.depositRefundMode === undefined ? (refund?.mode ?? "CASH") : reqOneOf(b, "depositRefundMode", PAY_MODES);
  await tx(async (x) => {
    const row = await getBookingRow(id, x);
    if (row.status !== "CONFIRMED") fail("RULE", `Only a CONFIRMED booking can be cancelled (this one is ${row.status})`);
    const paid = await totalPaidIn(x, id);
    const depositIn = Number((await x.execute({ sql: "SELECT COALESCE(SUM(amount),0) s FROM payments WHERE booking_id=? AND kind='DEPOSIT'", args: [id] })).rows[0].s);
    const rentPaid = paid - depositIn; // advance / balance money, not the deposit
    if (refund && refund.amount > rentPaid)
      fail("RULE", depositIn > 0
        ? `Cannot refund ₹${refund.amount} of the rent advance; only ₹${rentPaid} of rent was received (the ₹${depositIn} security deposit is returned in full automatically)`
        : `Cannot refund ₹${refund.amount}; only ₹${paid} was received`);
    await x.execute({ sql: "UPDATE booking_items SET active=0 WHERE booking_id=?", args: [id] });
    await x.execute({
      sql: "UPDATE bookings SET status='CANCELLED', deposit_status=?, return_notes=COALESCE(?,return_notes), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",
      args: [depositIn > 0 ? "REFUNDED" : "NOT_COLLECTED", reason ? `Cancelled: ${reason}` : null, id],
    });
    if (refund && refund.amount > 0) await insertPayment(x, id, "REFUND", refund.amount, refund.mode, "Advance refund on cancellation", admin.id);
    if (depositIn > 0) await insertPayment(x, id, "REFUND", depositIn, depositMode as PayMode, "Security deposit returned on cancellation", admin.id);
    await audit(x, admin.id, "booking.cancel", "booking", id, { status: "CONFIRMED", paid },
      { status: "CANCELLED", refunded: refund?.amount ?? 0, advanceKept: rentPaid - (refund?.amount ?? 0), depositReturned: depositIn, reason });
  });
  return getBookingDto(id);
}

// ---------------------------------------------------------------- reschedule (admin)
/**
 * Move a booking's dates. CONFIRMED: both dates may move (not into the past). OUT_ON_RENT: only the return date may move
 * (an extension or an agreed early return); the pickup already happened. The database overlap trigger re-checks every garment.
 */
export async function rescheduleBooking(admin: SessionUser, id: string, b: Record<string, unknown>): Promise<BookingDto> {
  const pickup = reqDate(b, "pickupDate");
  const due = reqDate(b, "returnDueDate");
  const reason = str(b, "reason", { max: 300 })!;
  if (due < pickup) fail("VALIDATION", "The return date cannot be before the pickup date.", { field: "returnDueDate" });
  if (daysBetween(pickup, due) + 1 > MAX_DAYS) fail("VALIDATION", `Rental cannot be longer than ${MAX_DAYS} days`, { field: "returnDueDate" });

  let garmentIds: string[] = [];
  try {
    await tx(async (x) => {
      const row = await getBookingRow(id, x);
      const status = String(row.status);
      if (status !== "CONFIRMED" && status !== "OUT_ON_RENT") fail("RULE", `A ${status} booking cannot be rescheduled`);
      if (status === "OUT_ON_RENT" && pickup !== String(row.pickup_date))
        fail("RULE", "This booking is already out on rent: only the return date can change", { field: "pickupDate" });
      if (status === "CONFIRMED" && pickup < todayIST()) fail("VALIDATION", "The pickup date cannot be in the past.", { field: "pickupDate" });
      if (pickup === String(row.pickup_date) && due === String(row.return_due_date)) fail("RULE", "The dates are unchanged");

      garmentIds = (await bookingGarments(x, id)).map((g) => g.id);
      // the trigger raises GARMENT_CONFLICT here if any garment is held by another active booking in the new window
      await x.execute({ sql: "UPDATE booking_items SET pickup_date=?, return_due_date=? WHERE booking_id=? AND active=1", args: [pickup, due, id] });

      // a longer or shorter stay changes the rent (listed rent covers N days, extra days cost more): reprice only when the day count changed
      const oldDays = rentalDays(String(row.pickup_date), String(row.return_due_date));
      const newDays = rentalDays(pickup, due);
      const oldRental = Number(row.rental_total);
      let newRental = oldRental;
      if (newDays !== oldDays) {
        const rules = await getRentRules(x);
        const items = (await x.execute({
          sql: `SELECT bi.id, bi.rental_price AS current, bi.base_rent, bi.included_days, bi.extra_per_day, g.rental_price AS listed FROM booking_items bi JOIN garments g ON g.id = bi.garment_id WHERE bi.booking_id=? AND bi.active=1`,
          args: [id],
        })).rows;
        newRental = 0;
        for (const it of items) {
          // a rent the owner set by hand (different from the standard rent for the OLD number of days) is kept as it is
          // a costume with a saved rent plan is repriced from that plan for the new number of days
          const savedPlan = it.base_rent != null ? { baseRent: Number(it.base_rent), includedDays: Number(it.included_days), extraPerDay: Number(it.extra_per_day) } : null;
          const wasStandard = Number(it.current) === rentForDays(Number(it.listed), oldDays, rules);
          const price = savedPlan ? rentFromPlan(savedPlan, newDays) : wasStandard ? rentForDays(Number(it.listed), newDays, rules) : Number(it.current);
          newRental += price;
          if (price !== Number(it.current)) await x.execute({ sql: "UPDATE booking_items SET rental_price=? WHERE id=?", args: [price, it.id] });
        }
        // never let the bill fall below money already received (it would be stranded)
        const newTotal = newRental + Number(row.deposit_total) + Number(row.dry_clean_charge) + Number(row.transit_charge);
        const paid = await totalPaidIn(x, id);
        if (newTotal < paid)
          fail("RULE", `A shorter stay makes the bill ₹${newTotal}, less than the ₹${paid} already received. Ask the owner to adjust the charges first.`, { total: newTotal, paid });
      }
      await x.execute({
        sql: "UPDATE bookings SET pickup_date=?, return_due_date=?, rental_total=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",
        args: [pickup, due, newRental, id],
      });
      await audit(
        x, admin.id, "booking.reschedule", "booking", id,
        { pickup: row.pickup_date, due: row.return_due_date, rental: oldRental },
        { pickup, due, reason, rental: newRental },
      );
    });
  } catch (e) {
    if (isConflictError(e)) throw conflictError(await findConflicts(db(), garmentIds, pickup, due, id));
    throw e;
  }
  return getBookingDto(id);
}

// ---------------------------------------------------------------- edit
export async function updateBooking(user: SessionUser, id: string, b: Record<string, unknown>): Promise<BookingDto> {
  const eventName = str(b, "eventName", { optional: true, max: 150 });
  const eventDate = b.eventDate === undefined ? undefined : reqDate(b, "eventDate");
  const notes = str(b, "notes", { optional: true, max: 1000 });
  const dry = int(b, "dryCleanCharge", { optional: true, max: 1_000_000 });
  const transit = int(b, "transitCharge", { optional: true, max: 1_000_000 });
  const damage = int(b, "damageCharge", { optional: true, max: 10_000_000 });
  const cleaning = int(b, "cleaningCharge", { optional: true, max: 10_000_000 });
  // owner-set rent per costume (discount for a friend / relative, or a correction): { "BDL-02": 3000 }
  const rentIn = obj(b, "rentalPrices", true);
  const rentalPrices: Record<string, number> = {};
  for (const [k, v] of Object.entries(rentIn ?? {})) {
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 1_000_000) fail("VALIDATION", `rentalPrices.${k}: must be a whole rupee amount (0 to 1000000)`, { field: "rentalPrices" });
    rentalPrices[k.toUpperCase()] = v as number;
  }
  const plansIn = obj(b, "rentalPlans", true);
  const rentalPlans: Record<string, RentPlan> = {};
  for (const [k, v] of Object.entries(plansIn ?? {})) {
    const p = (v ?? {}) as Record<string, unknown>;
    const ok = (n: unknown, max: number, min = 0) => typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;
    if (!ok(p.baseRent, 1_000_000) || !ok(p.includedDays, 30) || !ok(p.extraPerDay, 1_000_000)) fail("VALIDATION", `rentalPlans.${k}: rent, days covered (0 to 30) and extra day charge must be whole numbers`, { field: "rentalPlans" });
    if (rentalPrices[k.toUpperCase()] !== undefined) fail("VALIDATION", `rentalPlans.${k}: send either rentalPrices or rentalPlans for a costume, not both`, { field: "rentalPlans" });
    rentalPlans[k.toUpperCase()] = { baseRent: p.baseRent as number, includedDays: p.includedDays as number, extraPerDay: p.extraPerDay as number };
  }
  const rentTouched = Object.keys(rentalPrices).length + Object.keys(rentalPlans).length > 0;
  // owner: security deposit per costume (a correction of what was entered or taken from stock)
  const depIn = obj(b, "deposits", true);
  const newDeposits: Record<string, number> = {};
  for (const [k, v] of Object.entries(depIn ?? {})) {
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 1_000_000) fail("VALIDATION", `deposits.${k}: must be a whole rupee amount (0 to 1000000)`, { field: "deposits" });
    newDeposits[k.toUpperCase()] = v as number;
  }
  const depositTouched = Object.keys(newDeposits).length > 0;
  const moneyTouched = [dry, transit, damage, cleaning].some((v) => v !== undefined) || rentTouched || depositTouched;
  if (moneyTouched && user.role !== "admin") fail("FORBIDDEN", "Only the owner can change money fields");

  await tx(async (x) => {
    const row = await getBookingRow(id, x);
    const status = String(row.status);
    if (status === "CANCELLED") fail("RULE", "A cancelled booking cannot be edited");
    if ((dry !== undefined || transit !== undefined || rentTouched) && status === "COMPLETED") fail("RULE", "Charges cannot be changed after the booking is completed");
    if (depositTouched && status === "COMPLETED") fail("RULE", "The security deposit cannot be changed after the booking is completed");
    let newRental = Number(row.rental_total);
    const rentBefore: Record<string, number> = {};
    if (rentTouched) {
      const items = (await x.execute({ sql: "SELECT id,garment_id,rental_price FROM booking_items WHERE booking_id=? AND active=1", args: [id] })).rows;
      const bookingDays = rentalDays(String(row.pickup_date), String(row.return_due_date));
      for (const [g, p] of Object.entries(rentalPlans)) rentalPrices[g] = rentFromPlan(p, bookingDays);
      const unknown = Object.keys(rentalPrices).filter((g) => !items.some((i) => String(i.garment_id) === g));
      if (unknown.length) fail("VALIDATION", `Not in this booking: ${unknown.join(", ")}`, { field: "rentalPrices" });
      newRental = 0;
      for (const it of items) {
        const g = String(it.garment_id);
        const price = rentalPrices[g] ?? Number(it.rental_price);
        if (rentalPrices[g] !== undefined && price !== Number(it.rental_price)) rentBefore[g] = Number(it.rental_price);
        newRental += price;
      }
    }
    let newDepositTotal = Number(row.deposit_total);
    const depBefore: Record<string, number> = {};
    if (depositTouched) {
      const items = (await x.execute({ sql: "SELECT garment_id,security_deposit FROM booking_items WHERE booking_id=? AND active=1", args: [id] })).rows;
      const unknown = Object.keys(newDeposits).filter((g) => !items.some((i) => String(i.garment_id) === g));
      if (unknown.length) fail("VALIDATION", `Not in this booking: ${unknown.join(", ")}`, { field: "deposits" });
      newDepositTotal = 0;
      for (const it of items) {
        const g = String(it.garment_id);
        const d = newDeposits[g] ?? Number(it.security_deposit);
        if (newDeposits[g] !== undefined && d !== Number(it.security_deposit)) depBefore[g] = Number(it.security_deposit);
        newDepositTotal += d;
      }
      const taken = Number((await x.execute({ sql: "SELECT COALESCE(SUM(amount),0) s FROM payments WHERE booking_id=? AND kind='DEPOSIT'", args: [id] })).rows[0].s);
      if (newDepositTotal < taken)
        fail("RULE", `The security deposit cannot be less than the ₹${taken} already received as deposit. To give deposit money back, cancel the booking (the deposit returns in full) or settle it at return.`, { taken });
    }
    if (dry !== undefined || transit !== undefined || rentTouched || depositTouched) {
      // never let the total drop below what the customer has already paid: that money would be stranded (no refund path before return)
      const newTotal =
        newRental + newDepositTotal + (dry ?? Number(row.dry_clean_charge)) + (transit ?? Number(row.transit_charge));
      const paid = await totalPaidIn(x, id);
      if (newTotal < paid)
        fail(
          "RULE",
          `Charges cannot be lowered so the total (₹${newTotal}) is below the ₹${paid} already received. To give money back, cancel the booking with an advance refund and create it again.`,
          { total: newTotal, paid },
        );
    }
    let settleFields: { late_fee: number; refund: number; additional: number; deposit_status: string } | undefined;
    if (damage !== undefined || cleaning !== undefined) {
      if (status !== "COMPLETED") fail("RULE", "Damage / cleaning charges can only be corrected after return");
      const refunds = Number((await x.execute({ sql: "SELECT COALESCE(SUM(amount),0) s FROM payments WHERE booking_id=? AND kind='REFUND'", args: [id] })).rows[0].s);
      if (refunds > 0) fail("RULE", "The deposit refund was already paid; adjust with the owner manually (record an EXTRA payment if more is owed)");
      const pct = Number(await getSetting(x, "late_fee_percent", "15"));
      const s = settle({
        depositTotal: Number(row.deposit_total), rentalTotal: Number(row.rental_total),
        damage: damage ?? Number(row.damage_charge), cleaning: cleaning ?? Number(row.cleaning_charge), lateDays: Number(row.late_days), latePercent: pct,
      });
      settleFields = { late_fee: s.lateFee, refund: s.refund, additional: s.additionalDue, deposit_status: depositStatusAfter(Number(row.deposit_total), s.refund, false) };
    }
    if (rentTouched) {
      for (const [g, price] of Object.entries(rentalPrices))
        await x.execute(
          rentalPlans[g]
            ? { sql: "UPDATE booking_items SET rental_price=?, base_rent=?, included_days=?, extra_per_day=? WHERE booking_id=? AND garment_id=? AND active=1", args: [price, rentalPlans[g].baseRent, rentalPlans[g].includedDays, rentalPlans[g].extraPerDay, id, g] }
            // a flat total has no plan behind it
            : { sql: "UPDATE booking_items SET rental_price=?, base_rent=NULL, included_days=NULL, extra_per_day=NULL WHERE booking_id=? AND garment_id=? AND active=1", args: [price, id, g] },
        );
      await x.execute({ sql: "UPDATE bookings SET rental_total=? WHERE id=?", args: [newRental, id] });
    }
    if (depositTouched) {
      for (const [g, d] of Object.entries(newDeposits))
        await x.execute({ sql: "UPDATE booking_items SET security_deposit=? WHERE booking_id=? AND garment_id=? AND active=1", args: [d, id, g] });
      await x.execute({
        sql: "UPDATE bookings SET deposit_total=?, deposit_status=CASE WHEN ?=0 THEN 'NOT_COLLECTED' WHEN deposit_status='NOT_COLLECTED' THEN 'HELD' ELSE deposit_status END WHERE id=?",
        args: [newDepositTotal, newDepositTotal, id],
      });
      if (Object.keys(depBefore).length)
        await audit(x, user.id, "booking.deposit_edit", "booking", id, depBefore, Object.fromEntries(Object.keys(depBefore).map((g) => [g, newDeposits[g]])));
    }
    const before = { rental: row.rental_total, dry: row.dry_clean_charge, transit: row.transit_charge, damage: row.damage_charge, cleaning: row.cleaning_charge, refund: row.refund_amount, additionalDue: row.additional_due };
    await x.execute({
      sql: `UPDATE bookings SET event_name=COALESCE(?,event_name), event_date=COALESCE(?,event_date), notes=COALESCE(?,notes),
              dry_clean_charge=COALESCE(?,dry_clean_charge), transit_charge=COALESCE(?,transit_charge),
              damage_charge=COALESCE(?,damage_charge), cleaning_charge=COALESCE(?,cleaning_charge),
              late_fee=COALESCE(?,late_fee), refund_amount=COALESCE(?,refund_amount), additional_due=COALESCE(?,additional_due), deposit_status=COALESCE(?,deposit_status),
              updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`,
      args: [eventName ?? null, eventDate ?? null, notes ?? null, dry ?? null, transit ?? null, damage ?? null, cleaning ?? null,
        settleFields?.late_fee ?? null, settleFields?.refund ?? null, settleFields?.additional ?? null, settleFields?.deposit_status ?? null, id],
    });
    if (moneyTouched) {
      const a = (await x.execute({ sql: "SELECT dry_clean_charge,transit_charge,damage_charge,cleaning_charge,refund_amount,additional_due FROM bookings WHERE id=?", args: [id] })).rows[0];
      await audit(x, user.id, "booking.money_edit", "booking", id, before, { rental: newRental, dry: a.dry_clean_charge, transit: a.transit_charge, damage: a.damage_charge, cleaning: a.cleaning_charge, refund: a.refund_amount, additionalDue: a.additional_due });
    }
  });
  return getBookingDto(id);
}
