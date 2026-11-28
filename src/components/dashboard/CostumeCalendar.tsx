"use client";

import React, { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface CalendarChip {
  code: string;
  name: string;
  kind: "pickup" | "return";
  bookingId: string;
}

export interface CalendarDay {
  date: string; // YYYY-MM-DD (local)
  chips: CalendarChip[];
}

/** Show this many pills per day before collapsing behind "+N more". */
const VISIBLE = 2;

/** "Maharaja Ivory Raw Silk Embroidered Sherwani" -> "Embroidered Sherwani". */
function shortName(name: string): string {
  const words = name.trim().split(/\s+/);
  return words.length <= 2 ? name.trim() : words.slice(-2).join(" ");
}

function parseLocal(date: string) {
  return new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));
}

function Pill({ chip }: { chip: CalendarChip }) {
  const pickup = chip.kind === "pickup";
  return (
    <Link
      href={`/erp/bookings?orderId=${chip.bookingId}`}
      title={`${pickup ? "Pickup" : "Return due"}: ${chip.name} (${chip.code})`}
      className={cn(
        "flex items-center gap-1.5 min-h-10 px-2.5 rounded-lg border text-[11px] leading-tight min-w-0",
        pickup
          ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A] active:bg-[#FDE68A]"
          : "bg-[#E0F2FE] text-[#075985] border-[#BAE6FD] active:bg-[#BAE6FD]"
      )}
    >
      <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", pickup ? "bg-[#D97706]" : "bg-[#0284C7]")} aria-hidden="true" />
      <span className="num font-bold shrink-0">{chip.code}</span>
      <span aria-hidden="true" className="opacity-50 shrink-0">·</span>
      <span className="font-medium truncate">{shortName(chip.name)}</span>
    </Link>
  );
}

export function CostumeCalendar({ week, loading }: { week: CalendarDay[]; loading: boolean }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const hasAny = week.some((d) => d.chips.length > 0);

  return (
    <section className="surface p-4 md:p-5" aria-label="Costume calendar, next 7 days">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="eyebrow text-[#7C3AED]">NEXT 7 DAYS</span>
          <h2 className="section-title text-lg text-[#18141E] mt-0.5">Costume Calendar</h2>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#5B5566] shrink-0">
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#D97706]" />Pickup</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#0284C7]" />Return</span>
        </div>
      </div>

      <ul className="mt-3 divide-y divide-[#F0EBF5] md:divide-y-0 md:grid md:grid-cols-7 md:gap-2.5">
        {week.map((d, i) => {
          const dt = parseLocal(d.date);
          const isToday = i === 0;
          const open = !!expanded[d.date];
          const shown = open ? d.chips : d.chips.slice(0, VISIBLE);
          const hidden = d.chips.length - shown.length;
          return (
            <li
              key={d.date}
              className={cn(
                "flex gap-3 py-2.5 md:py-3 md:px-2.5 md:flex-col md:gap-2 md:rounded-xl md:border",
                isToday ? "md:border-[#BE123C]/40 md:bg-[#FFF1F2]" : "md:border-[#E8E2F0] md:bg-[#F8F6FA]"
              )}
            >
              {/* date badge */}
              <div className="w-12 shrink-0 flex flex-col items-center md:w-auto md:flex-row md:items-baseline md:justify-between">
                <span
                  className={cn(
                    "text-[10px] font-bold uppercase tracking-wider",
                    isToday ? "text-[#BE123C]" : "text-[#8C8499]"
                  )}
                >
                  {isToday ? "Today" : dt.toLocaleDateString("en-IN", { weekday: "short" })}
                </span>
                <span
                  className={cn(
                    "num text-base font-bold md:text-xs",
                    isToday ? "text-[#BE123C]" : "text-[#18141E]"
                  )}
                >
                  {dt.getDate()}
                </span>
              </div>

              {/* items */}
              <div className="flex-1 min-w-0 flex flex-col gap-1.5 justify-center">
                {d.chips.length === 0 ? (
                  <span className="text-[11px] text-[#8C8499]/80">Free</span>
                ) : (
                  <>
                    {shown.map((c, k) => (
                      <Pill key={`${c.bookingId}-${c.code}-${k}`} chip={c} />
                    ))}
                    {(hidden > 0 || (open && d.chips.length > VISIBLE)) && (
                      <button
                        type="button"
                        onClick={() => setExpanded((s) => ({ ...s, [d.date]: !open }))}
                        aria-expanded={open}
                        className="num min-h-10 px-2.5 rounded-lg text-[11px] font-semibold text-[#7C3AED] bg-[#F5F0FF] border border-[#E9DDFB] text-left"
                      >
                        {open ? "Show less" : `+${hidden} more`}
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {!hasAny && !loading && (
        <p className="text-[11px] text-[#8C8499] mt-3">No pickups or returns scheduled this week.</p>
      )}
    </section>
  );
}
