import type { BookingDto } from "@/types/api";

/**
 * One way to read a booking's money, used by every screen and by the WhatsApp slip.
 *   Total = Rent + Extra charge + Dry clean + Transit + Security deposit (refundable)
 *   Final amount to collect = Total - what was received so far
 * "Rent" is the costume rent for the days it covers; "Extra charge" is the extra-day charge on top of it.
 */
export function amountLines(b: Pick<BookingDto, "items" | "rentalTotal" | "depositTotal" | "dryCleanCharge" | "transitCharge" | "grandTotal" | "amountPaid" | "balanceDue"> & { payments?: { kind: string; amount: number }[] }) {
  const rent = b.items.reduce((s, i) => s + (i.plan ? i.plan.baseRent : i.rentalPrice), 0);
  const extra = Math.max(0, b.rentalTotal - rent);
  return {
    rent: b.rentalTotal - extra,
    extra,
    dry: b.dryCleanCharge,
    transit: b.transitCharge,
    deposit: b.depositTotal,
    total: b.grandTotal,
    paid: b.amountPaid,
    /** the part of what was received that is the security deposit */
    depositPaid: (b.payments ?? []).filter((p) => p.kind === "DEPOSIT").reduce((s, p) => s + p.amount, 0),
    due: b.balanceDue,
  };
}
