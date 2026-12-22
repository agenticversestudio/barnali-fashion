import type { SessionUser } from "@/types/api";
import { audit } from "../audit";
import { tx } from "../db";
import { fail } from "../http";
import { closedOn } from "./cash";
import { getBookingRow } from "./bookings";

/**
 * Owner only, after the Master Delete Code has been checked. Permanently removes a booking with its items and payments.
 * Costumes, customer and care jobs stay (care jobs / photos just lose the link to this booking). The audit entry keeps a snapshot.
 * Refused when the costume is out on rent, or when a payment sits on a day whose cash is already closed (it would change a closed day).
 */
export async function deleteBooking(admin: SessionUser, id: string): Promise<{ paymentsRemoved: number }> {
  return tx(async (x) => {
    const b = await getBookingRow(id, x);
    if (String(b.status) === "OUT_ON_RENT") fail("RULE", "This booking is out on rent. Take the return or cancel it first, then delete.");

    const pay = (await x.execute({ sql: "SELECT id,kind,amount,mode,paid_on FROM payments WHERE booking_id=? ORDER BY id", args: [id] })).rows;
    for (const d of new Set(pay.map((p) => String(p.paid_on)))) {
      if (await closedOn(x, d)) fail("RULE", `A payment on ${d} is in a cash closing that is already closed. Re-open that day in Cash Closing first, then delete.`, { date: d });
    }
    const items = (await x.execute({ sql: "SELECT garment_id,rental_price FROM booking_items WHERE booking_id=?", args: [id] })).rows;
    const customer = (await x.execute({ sql: "SELECT name,phone FROM customers WHERE id=?", args: [b.customer_id] })).rows[0];

    await x.execute({ sql: "UPDATE care_jobs SET booking_id=NULL WHERE booking_id=?", args: [id] });
    await x.execute({ sql: "UPDATE photos SET booking_id=NULL WHERE booking_id=?", args: [id] });
    await x.execute({ sql: "DELETE FROM payments WHERE booking_id=?", args: [id] });
    await x.execute({ sql: "DELETE FROM booking_items WHERE booking_id=?", args: [id] });
    await x.execute({ sql: "DELETE FROM bookings WHERE id=?", args: [id] });

    await audit(x, admin.id, "booking.delete", "booking", id, {
      status: b.status,
      customer: customer ? { name: customer.name, phone: customer.phone } : undefined,
      event: b.event_name,
      dates: { pickup: b.pickup_date, due: b.return_due_date },
      garments: items.map((i) => String(i.garment_id)),
      rentalTotal: Number(b.rental_total),
      payments: pay.map((p) => ({ kind: p.kind, amount: Number(p.amount), mode: p.mode, paidOn: p.paid_on })),
    });
    return { paymentsRemoved: pay.length };
  });
}
