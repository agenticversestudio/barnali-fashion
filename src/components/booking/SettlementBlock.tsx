import { formatINR } from "@/lib/utils";
import type { BookingDto } from "@/types/api";

/**
 * After return: where the security deposit went. Deposit - late fee - damage - cleaning = deposit given back.
 * If the deductions are more than the deposit, the rest is what the customer still owes.
 */
export function SettlementBlock({ b }: { b: BookingDto }) {
  if (b.status !== "COMPLETED") return null;
  const row = "flex items-baseline justify-between gap-3";
  const minus = "text-rose-800 [html[data-theme='dark']_&]:text-[#E49D97]";
  const given = b.depositStatus === "REFUNDED" || b.depositStatus === "PARTIALLY_REFUNDED";
  const state = given ? "Given back to the customer" : b.depositStatus === "FORFEITED" ? "Fully used for the charges above" : b.refundAmount > 0 ? "Waiting to be given back" : "";
  return (
    <div className="rounded-xl border border-line bg-ivory p-3 text-xs space-y-1.5" aria-label="Deposit settlement">
      <div className="text-[10px] font-bold uppercase text-ink-soft">What happened to the security deposit</div>
      <div className={row}><span className="text-ink-soft">Security deposit held</span><span className="num font-semibold text-ink">{formatINR(b.depositTotal)}</span></div>
      {b.lateFee > 0 && <div className={`${row} ${minus}`}><span>Late fee ({b.lateDays} day{b.lateDays === 1 ? "" : "s"})</span><span className="num font-semibold">− {formatINR(b.lateFee)}</span></div>}
      {b.damageCharge > 0 && <div className={`${row} ${minus}`}><span>Damage</span><span className="num font-semibold">− {formatINR(b.damageCharge)}</span></div>}
      {b.cleaningCharge > 0 && <div className={`${row} ${minus}`}><span>Cleaning</span><span className="num font-semibold">− {formatINR(b.cleaningCharge)}</span></div>}
      <div className={`${row} border-t-2 border-plum pt-1.5 font-black text-ink`}>
        <span>Deposit to give back</span>
        <span className="num text-sm">{formatINR(b.refundAmount)}</span>
      </div>
      {state && <div className="text-[10px] text-mute text-right">{state}</div>}
      {b.additionalDue > 0 && (
        <div className="text-[11px] text-rose-800 [html[data-theme='dark']_&]:text-[#E49D97]">
          The charges are more than the deposit. The customer still owes {formatINR(b.additionalDue)}.
        </div>
      )}
    </div>
  );
}
