import { describe, expect, it } from "vitest";
import { formatWhatsAppReceipt, noRefundPolicyWhatsAppLines, NO_REFUND_POLICY_POINTS } from "@/lib/whatsappReceipt";
import type { BookingDto } from "@/types/api";

const base = {
  id: "BF-BK-2026-001", customer: { id: "C1", name: "Test", phone: "9000000001" }, eventName: "E", eventDate: "2026-12-30",
  pickupDate: "2026-12-29", returnDueDate: "2026-12-31", items: [], rentalTotal: 1000, depositTotal: 2000, dryCleanCharge: 0, transitCharge: 0,
  grandTotal: 3000, amountPaid: 500, balanceDue: 2500, payments: [], damageCharge: 0, cleaningCharge: 0, lateDays: 0, lateFee: 0,
  refundAmount: 0, additionalDue: 0, depositStatus: "NOT_COLLECTED", isOverdue: false, createdAt: "2026-12-20T00:00:00Z",
} as unknown as BookingDto;

describe("no-refund policy on receipts", () => {
  for (const status of ["CONFIRMED", "OUT_ON_RENT", "COMPLETED", "CANCELLED"] as const) {
    it(`WhatsApp receipt for ${status} carries the no-refund policy`, () => {
      const text = formatWhatsAppReceipt({ ...base, status });
      expect(text).toContain("NO REFUND POLICY");
      for (const p of NO_REFUND_POLICY_POINTS) expect(text).toContain(p);
      expect(text).not.toContain("100% refundable");
    });
  }
  it("shared block is a heading plus one bullet per point", () => {
    expect(noRefundPolicyWhatsAppLines().length).toBe(1 + NO_REFUND_POLICY_POINTS.length);
  });
});
