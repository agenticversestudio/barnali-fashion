"use client";

import { LoadError, loadErrorMessage } from "@/components/ui/LoadError";
import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Filter,
  Shirt,
  Clock,
  Sparkles,
  Info,
  X,
  Phone,
  MessageCircle,
  Loader2,
  Calendar,
} from "lucide-react";
import { garmentsApi } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/utils";
import { todayIST } from "@/lib/dates";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { AvailabilityRow } from "@/types/api";
import { EmptyState } from "@/components/ui/EmptyState";

export default function AvailabilityCalendarPage() {
  const [rows, setRows] = useState<AvailabilityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");

  // Date range navigation: Month / Year (defaults to current date)
  // Placeholder values keep prerender deterministic; real date is set after mount.
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(1);
  const [todayStr, setTodayStr] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // India date, not the device clock: the matrix and "today" marker must flip at midnight IST
    const today = todayIST();
    setYear(+today.slice(0, 4));
    setMonth(+today.slice(5, 7));
    setTodayStr(today);
    setReady(true);
  }, []);
  const [selectedCell, setSelectedCell] = useState<{
    garmentId: string;
    garmentName: string;
    date: string;
    booking?: { bookingId: string; from: string; to: string; status: string };
  } | null>(null);

  // Calculate days in the selected month
  const daysInMonth = new Date(year, month, 0).getDate();
  const dayNumbers = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const fromDateStr = `${year}-${String(month).padStart(2, "0")}-01`;
  const toDateStr = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await garmentsApi.getAvailability(
        fromDateStr,
        toDateStr,
        selectedCategory !== "ALL" ? selectedCategory : undefined
      );
      setRows(res.items || []);
    } catch (err) {
      console.error("Failed to load availability matrix:", err);
      setLoadError(loadErrorMessage(err, "Could not load the calendar."));
    } finally {
      setLoading(false);
    }
  }, [fromDateStr, toDateStr, selectedCategory]);

  useEffect(() => {
    if (ready) loadAvailability();
  }, [ready, loadAvailability]);

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const handlePrevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const baseCategories = [
    "Engagement Gown",
    "Pre-Wedding Gown",
    "Bridal Lehenga",
    "Sider Lehenga",
    "Maternity Gown",
    "Normal Blazer",
    "Double Breasted Blazer",
    "Bandhgala / Jodhpuri",
    "Tuxedo",
    "Indo-Western",
    "Couple Pair (Pre-Wedding)",
    "Haldi & Mehendi Outfit",
    "Jewellery",
  ];
  // custom categories that exist in stock must also be filterable here
  const [extraCats, setExtraCats] = useState<string[]>([]);
  useEffect(() => {
    if (selectedCategory === "ALL") setExtraCats(Array.from(new Set(rows.map((r) => r.category).filter((c) => c && !baseCategories.includes(c)))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, selectedCategory]);
  const categories = ["ALL", ...baseCategories, ...extraCats];

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="surface p-4 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="page-title text-xl md:text-2xl">
              Calendar Availability Matrix
            </h1>
            <span className="text-xs font-mono font-semibold bg-plum/10 text-plum px-2.5 py-0.5 rounded-full">
              {rows.length} Pieces
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Visual 30-day timeline to inspect garment availability and prevent double bookings.
          </p>
        </div>

        {/* Month Selector Controls */}
        <div className="flex items-center gap-2 bg-stone-50 p-1 rounded-xl border border-stone-200">
          <button
            onClick={handlePrevMonth}
            className="p-1.5 hover:bg-white rounded-lg text-stone-600 transition-colors shadow-2xs min-h-11 min-w-11 inline-flex items-center justify-center"
            title="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="section-title text-xs px-3 min-w-[130px] text-center">
            {monthNames[month - 1]} {year}
          </span>
          <button
            onClick={handleNextMonth}
            className="p-1.5 hover:bg-white rounded-lg text-stone-600 transition-colors shadow-2xs min-h-11 min-w-11 inline-flex items-center justify-center"
            title="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Categories Filter Strip with Right-Edge Fade Mask */}
      <div className="surface p-3 md:p-4 relative overflow-hidden">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pr-10">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setSelectedCategory(c)}
              className={`px-4 min-h-11 py-2 rounded-full text-xs font-medium whitespace-nowrap transition-all shrink-0 border cursor-pointer ${
                selectedCategory === c
                  ? "bg-accent text-accent-fg font-semibold border-accent shadow-xs"
                  : "bg-subtle hover:bg-subtle-hover text-ink-soft border-line"
              }`}
            >
              {c === "ALL" ? "All Categories" : c}
            </button>
          ))}
        </div>
        <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-surface via-surface/85 to-transparent" />
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-ink-soft px-1" aria-label="Calendar legend">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-amber-500/80 [html[data-theme='dark']_&]:bg-[#E69D63] [html[data-theme='dark']_&]:shadow-[0_0_8px_rgba(230,157,99,0.5)]" />Booked (confirmed)</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-blue-500/80 [html[data-theme='dark']_&]:bg-[#60A5FA] [html[data-theme='dark']_&]:shadow-[0_0_8px_rgba(96,165,250,0.45)]" />Out on rent</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-stone-300 [html[data-theme='dark']_&]:bg-[#6E635C]" />Care / repair / retired</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-full border border-line bg-surface" />Free</span>
        <span className="text-mute">Tap any cell for details.</span>
      </div>

      {/* Main Sticky Calendar Matrix */}
      {loadError && !loading ? (
        <LoadError message={loadError} onRetry={loadAvailability} />
      ) : loading ? (
        <div className="surface p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-accent mx-auto mb-2" />
          <div className="text-xs text-mute">Computing 30-day availability matrix from database...</div>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState title="No costumes found for this category" hint="Pick another category to see its availability." />
      ) : (
        <div className="surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-ivory border-b border-line">
                  <th className="sticky left-0 bg-ivory z-20 w-32 sm:w-52 min-w-32 sm:min-w-52 py-3 px-3.5 border-r border-line shadow-[2px_0_4px_rgba(0,0,0,0.03)] font-bold text-stone-700 uppercase text-[10px]">
                    Costume SKU / Piece
                  </th>
                  {dayNumbers.map((d) => {
                    const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                    const isToday = todayStr ? dateStr === todayStr : false;
                    return (
                      <th
                        key={d}
                        className={`min-w-[36px] max-w-[40px] py-2 text-center font-mono border-r border-stone-100 text-[10px] ${
                          isToday ? "bg-amber-100 text-amber-950 font-bold" : "text-stone-500"
                        }`}
                      >
                        {d}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((row) => (
                  <tr key={row.garmentId} className="hover:bg-stone-50/70 transition-colors">
                    {/* Sticky SKU & Name column */}
                    <td className="sticky left-0 bg-white z-10 py-2.5 px-3.5 border-r border-line shadow-[2px_0_4px_rgba(0,0,0,0.02)]">
                      <div className="flex items-center justify-between">
                        <Link
                          href={`/crm/inventory/${row.garmentId}`}
                          className="font-mono font-bold text-xs text-plum hover:underline inline-flex items-center min-h-11"
                        >
                          {row.garmentId}
                        </Link>
                        <span className="hidden sm:block text-[10px] text-stone-400 font-mono truncate max-w-24" title={row.rack}>{row.rack}</span>
                      </div>
                      <div className="font-semibold text-stone-800 text-[11px] leading-tight line-clamp-2 sm:line-clamp-1 w-28 sm:w-44" title={row.name}>
                        {row.name}
                      </div>
                    </td>

                    {/* Day Cells */}
                    {dayNumbers.map((d) => {
                      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                      const busyBooking = row.busy.find(
                        (b) => dateStr >= b.from && dateStr <= b.to
                      );
                      const isUnavailable = row.status === "UNAVAILABLE" || row.status === "DAMAGED_REPAIR";

                      return (
                        <td
                          key={d}
                          onClick={() => {
                            setSelectedCell({
                              garmentId: row.garmentId,
                              garmentName: row.name,
                              date: dateStr,
                              booking: busyBooking,
                            });
                          }}
                          className={`min-w-[36px] max-w-[40px] h-10 border-r border-stone-100 text-center cursor-pointer p-0.5 transition-colors ${
                            busyBooking
                              ? busyBooking.status === "OUT_ON_RENT"
                                ? "bg-blue-500/80 hover:bg-blue-600 text-white"
                                : "bg-amber-500/80 hover:bg-amber-600 text-white"
                              : isUnavailable
                              ? "bg-stone-200/60"
                              : "hover:bg-emerald-50/60"
                          }`}
                          title={
                            busyBooking
                              ? `${row.name} — Booked (${busyBooking.bookingId})`
                              : `${row.name} — Available on ${dateStr}`
                          }
                        >
                          {busyBooking && (
                            <div className="w-full h-full flex items-center justify-center font-mono text-[9px] font-bold">
                              •
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cell Detail / Booking Popover Modal */}
      {selectedCell && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] z-50 animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-sm w-full p-5 border border-line shadow-2xl space-y-4 max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div>
                <span className="font-mono text-xs font-bold text-plum">
                  {selectedCell.garmentId}
                </span>
                <h3 className="section-title text-base line-clamp-1">
                  {selectedCell.garmentName}
                </h3>
              </div>
              <button
                onClick={() => setSelectedCell(null)}
                className="text-stone-400 hover:text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-stone-50 rounded-xl space-y-1">
                <div>Selected Date: <strong className="font-mono">{selectedCell.date}</strong></div>
                {selectedCell.booking ? (
                  <>
                    <div className="pt-1 text-rose-800 font-bold flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-rose-600" />
                      <span>Reserved / Out on Rent</span>
                    </div>
                    <div className="text-[11px] text-stone-600">
                      Booking: <strong className="font-mono">{selectedCell.booking.bookingId}</strong>
                    </div>
                    <div className="text-[11px] text-stone-600">
                      Status: <strong>{selectedCell.booking.status === "OUT_ON_RENT" ? "Out on rent" : "Confirmed booking"}</strong>
                    </div>
                    <div className="text-[11px] text-stone-500 font-mono">
                      Dates: {selectedCell.booking.from} → {selectedCell.booking.to}
                    </div>
                  </>
                ) : (
                  <div className="pt-1 text-emerald-700 font-bold flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <span>Piece is Available for Rent!</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
              {selectedCell.booking ? (
                <Link
                  href={`/crm/bookings?orderId=${selectedCell.booking.bookingId}`}
                  onClick={() => setSelectedCell(null)}
                  className="w-full py-2 bg-stone-900 hover:bg-stone-800 text-white text-center font-semibold rounded-xl text-xs"
                >
                  View Booking
                </Link>
              ) : (
                <Link
                  href={`/crm/bookings/new?sku=${selectedCell.garmentId}`}
                  onClick={() => setSelectedCell(null)}
                  className="w-full py-2 bg-plum hover:bg-plum-dark text-white text-center font-semibold rounded-xl text-xs"
                >
                  Book Costume Now
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
