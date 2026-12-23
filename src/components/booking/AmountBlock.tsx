import { amountLines } from "@/lib/amounts";
import { formatINR } from "@/lib/utils";
import type { BookingDto } from "@/types/api";

/** The same money summary on every screen: Rent, Extra charge, Deposit, Total, Received, Final amount to collect. */
export function AmountBlock({ b, compact = false }: { b: BookingDto; compact?: boolean }) {
  const a = amountLines(b);
  const depositNote =
    b.status === "CONFIRMED" ? "Refundable. Given back after the costume is returned."
    : b.status === "OUT_ON_RENT" ? "Held. Given back after the costume is returned."
    : "Settled at return.";
  const row = "flex items-baseline justify-between gap-3";
  return (
    <div className={`rounded-xl border border-line bg-ivory ${compact ? "p-2.5 text-[11px]" : "p-3 text-xs"} space-y-1.5`} aria-label="Amount summary">
      <div className={row}><span className="text-ink-soft">Rent</span><span className="num font-semibold text-ink">{formatINR(a.rent)}</span></div>
      {a.extra > 0 && <div className={row}><span className="text-ink-soft">Extra charge (extra days)</span><span className="num font-semibold text-ink">{formatINR(a.extra)}</span></div>}
      {a.dry > 0 && <div className={row}><span className="text-ink-soft">Dry clean</span><span className="num font-semibold text-ink">{formatINR(a.dry)}</span></div>}
      {a.transit > 0 && <div className={row}><span className="text-ink-soft">Transit / delivery</span><span className="num font-semibold text-ink">{formatINR(a.transit)}</span></div>}
      <div>
        <div className={row}><span className="text-ink-soft">Security deposit <span className="font-bold text-plum">(refundable)</span></span><span className="num font-semibold text-ink">{formatINR(a.deposit)}</span></div>
        <div className="text-[10px] text-mute">{depositNote}</div>
      </div>
      <div className={`${row} border-t border-line pt-1.5 font-bold text-ink`}><span>Total</span><span className="num">{formatINR(a.total)}</span></div>
      <div className={`${row} text-emerald-800 [html[data-theme='dark']_&]:text-[#8FC0A3]`}><span>Received so far</span><span className="num font-semibold">− {formatINR(a.paid)}</span></div>
      {a.depositPaid > 0 && <div className="text-[10px] text-mute text-right">of which security deposit {formatINR(a.depositPaid)}, rent {formatINR(a.paid - a.depositPaid)}</div>}
      <div className={`${row} border-t-2 border-plum pt-1.5 font-black text-ink`}>
        <span>{a.due > 0 ? "Final amount to collect" : "Fully paid"}</span>
        <span className={`num ${compact ? "text-sm" : "text-base"}`}>{formatINR(a.due)}</span>
      </div>
    </div>
  );
}
