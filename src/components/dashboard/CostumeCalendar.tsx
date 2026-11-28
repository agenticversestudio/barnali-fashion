"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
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

/** Rows shown per day before collapsing behind "+N more". */
const VISIBLE = 2;

/** "Maharaja Ivory Raw Silk Embroidered Sherwani" -> "Embroidered Sherwani". */
function shortName(name: string): string {
  const words = name.trim().split(/\s+/);
  return words.length <= 2 ? name.trim() : words.slice(-2).join(" ");
}

function parseLocal(date: string) {
  return new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));
}

const KIND = {
  pickup: { label: "Pickup", bar: "bg-[#D97706]", tag: "text-[#B45309]" },
  return: { label: "Return", bar: "bg-[#0284C7]", tag: "text-[#0369A1]" },
} as const;

function Row({ chip }: { chip: CalendarChip }) {
  const k = KIND[chip.kind];
  return (
    <Link
      href={`/erp/bookings?orderId=${chip.bookingId}`}
      title={`${k.label}: ${chip.name} (${chip.code})`}
      className="group flex items-stretch gap-2 min-h-10 rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-[#F5F2F8] active:bg-[#EFEAF6] focus-visible:outline-2 focus-visible:outline-[#7C3AED]"
    >
      <span className={cn("w-[3px] rounded-full shrink-0", k.bar)} aria-hidden="true" />
      <span className="flex-1 min-w-0 flex flex-col justify-center leading-tight">
        <span className="flex items-baseline justify-between gap-2">
          <span className="num text-xs font-semibold text-[#18141E] tracking-tight">{chip.code}</span>
          <span className={cn("text-[9px] font-bold uppercase tracking-wider shrink-0", k.tag)}>{k.label}</span>
        </span>
        <span className="text-[11px] text-[#5B5566] truncate mt-0.5">{shortName(chip.name)}</span>
      </span>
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
        <div className="flex items-center gap-3 text-[11px] font-medium text-[#5B5566] shrink-0">
          <span className="flex items-center gap-1.5"><span className="w-[3px] h-3 rounded-full bg-[#D97706]" />Pickup</span>
          <span className="flex items-center gap-1.5"><span className="w-[3px] h-3 rounded-full bg-[#0284C7]" />Return</span>
        </div>
      </div>

      <ul className="mt-3 divide-y divide-[#F0EBF5] md:divide-y-0 md:grid md:grid-cols-7 md:gap-2">
        {week.map((d, i) => {
          const dt = parseLocal(d.date);
          const isToday = i === 0;
          const open = !!expanded[d.date];
          const shown = open ? d.chips : d.chips.slice(0, VISIBLE);
          const hidden = d.chips.length - VISIBLE;
          const dayLabel = isToday ? "Today" : dt.toLocaleDateString("en-IN", { weekday: "short" });
          const monthLabel = dt.toLocaleDateString("en-IN", { month: "short" });
          return (
            <li
              key={d.date}
              className={cn(
                "flex gap-3 py-3 md:py-3 md:px-2.5 md:flex-col md:gap-2.5 md:rounded-xl md:border",
                isToday
                  ? "md:border-[#F4C2CB] md:bg-[#FFF7F8]"
                  : "md:border-[#EEE9F4] md:bg-white"
              )}
            >
              {/* day + date header */}
              <div className="w-11 shrink-0 flex flex-col items-center gap-1 md:w-auto md:flex-row md:justify-between md:items-center">
                <span
                  className={cn(
                    "text-[10px] font-bold uppercase tracking-[0.12em]",
                    isToday ? "text-[#BE123C]" : "text-[#8C8499]"
                  )}
                >
                  {dayLabel}
                </span>
                <span
                  className={cn(
                    "num inline-flex items-center justify-center w-8 h-8 rounded-full text-[15px] font-bold leading-none",
                    isToday ? "bg-[#BE123C] text-white" : "text-[#18141E]"
                  )}
                  title={`${dt.getDate()} ${monthLabel}`}
                >
                  {dt.getDate()}
                </span>
              </div>

              {/* items */}
              <div className="flex-1 min-w-0 flex flex-col gap-0.5 justify-center">
                {d.chips.length === 0 ? (
                  <span className="flex items-center gap-1.5 min-h-10 md:min-h-0 md:py-3 text-[11px] text-[#A39BB0]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#10B981]/70" aria-hidden="true" />
                    Free day
                  </span>
                ) : (
                  <>
                    {shown.map((c, k) => (
                      <Row key={`${c.bookingId}-${c.code}-${k}`} chip={c} />
                    ))}
                    {d.chips.length > VISIBLE && (
                      <button
                        type="button"
                        onClick={() => setExpanded((s) => ({ ...s, [d.date]: !open }))}
                        aria-expanded={open}
                        className="inline-flex items-center gap-1 min-h-10 px-1.5 -mx-1.5 rounded-lg text-[11px] font-semibold text-[#7C3AED] hover:bg-[#F5F0FF] self-start"
                      >
                        {open ? (
                          <>Show less <ChevronUp className="w-3.5 h-3.5" /></>
                        ) : (
                          <>
                            <span className="num">+{hidden}</span> more <ChevronDown className="w-3.5 h-3.5" />
                          </>
                        )}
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
