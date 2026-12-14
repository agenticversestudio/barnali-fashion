"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  TrendingUp,
  Download,
  Printer,
  Award,
  Calendar,
  Loader2,
  AlertTriangle,
  Lock,
} from "lucide-react";
import { reportsApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatINR } from "@/lib/utils";
import { todayIST } from "@/lib/dates";
import type { ReportSummary } from "@/types/api";
import { EmptyState } from "@/components/ui/EmptyState";

type CsvType = Parameters<typeof reportsApi.getExportUrl>[0];
const CSV_EXPORTS: { type: CsvType; label: string }[] = [
  { type: "bookings", label: "Bookings" },
  { type: "payments", label: "Payments" },
  { type: "expenses", label: "Expenses" },
  { type: "garments", label: "Garments" },
  { type: "customers", label: "Customers" },
  { type: "cashclosings", label: "Cash Closings" },
];

export default function ReportsPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<CsvType | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Date filters (defaults to start of current month to today, set in useEffect)
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const loadSummary = useCallback(async (from: string, to: string) => {
    if (!from || !to) {
      setError("Pick both a start and an end date.");
      return;
    }
    if (from > to) {
      setError("The start date must not be after the end date.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setSummary(await reportsApi.getSummary(from, to));
    } catch (err: any) {
      setSummary(null);
      setError(err?.message || "Failed to load the report.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    const today = todayIST();
    const start = `${today.slice(0, 8)}01`;
    setFromDate(start);
    setToDate(today);
    loadSummary(start, today);
  }, [authLoading, isAdmin, loadSummary]);

  // fetch (not a bare link) so a failed/expired session shows a message instead of saving an error page as .csv
  const downloadCsv = async (type: CsvType) => {
    setExporting(type);
    setExportError(null);
    try {
      const res = await fetch(reportsApi.getExportUrl(type), { credentials: "same-origin" });
      if (!res.ok) {
        let msg = `Export failed (${res.status}).`;
        try {
          const j = await res.json();
          if (j?.error?.message) msg = j.error.message;
        } catch {
          /* not JSON */
        }
        throw new Error(msg);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `barnali-${type}-${todayIST()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setExportError(err?.message || "Export failed.");
    } finally {
      setExporting(null);
    }
  };

  if (!authLoading && !isAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-line p-12 text-center">
        <Lock className="w-6 h-6 text-stone-400 mx-auto mb-2" />
        <div className="text-sm font-semibold text-stone-800">Owner access only</div>
        <div className="text-xs text-stone-500 mt-1">Financial reports can only be viewed by an admin account.</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-gold-dark font-semibold uppercase tracking-wider mb-1">
            <TrendingUp className="w-4 h-4 text-plum" />
            <span>Turnover, Asset Utilization &amp; Demand Insights</span>
          </div>
          <h1 className="text-2xl page-title">Business Analytics &amp; Reports</h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => window.print()}
            className="btn-secondary text-xs px-3.5 py-2 rounded-full flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4 text-accent" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Date Range Selector & CSV Export Links */}
      <div className="no-print surface p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <Calendar className="w-4 h-4 text-accent" />
          <span className="font-bold text-ink-soft">Period:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            max={toDate || undefined}
            className="p-1.5 min-h-10 bg-subtle border border-line rounded-xl font-mono text-xs"
          />
          <span className="text-mute">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            min={fromDate || undefined}
            className="p-1.5 min-h-10 bg-subtle border border-line rounded-xl font-mono text-xs"
          />
          <button
            onClick={() => loadSummary(fromDate, toDate)}
            className="btn-primary px-4 min-h-10 rounded-full text-xs cursor-pointer"
          >
            Apply
          </button>
        </div>

        {/* CSV Export Links */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-mute font-semibold text-[11px]">Download Raw CSV (all dates):</span>
          {CSV_EXPORTS.map((c) => (
            <button
              key={c.type}
              type="button"
              onClick={() => downloadCsv(c.type)}
              disabled={exporting !== null}
              className="btn-secondary disabled:opacity-60 px-3 py-1.5 rounded-full text-[11px] flex items-center gap-1.5 min-h-9 cursor-pointer"
            >
              {exporting === c.type ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3 text-accent" />}
              <span>{c.label}</span>
            </button>
          ))}
        </div>
      </div>

      {exportError && (
        <div role="alert" className="no-print p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{exportError}</span>
        </div>
      )}

      {error && summary && (
        <div role="alert" className="no-print p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-line-soft p-12 text-center text-xs text-[#5B5566]">
          <Loader2 className="w-6 h-6 animate-spin text-plum mx-auto mb-2" />
          Aggregating financial and asset utilization analytics...
        </div>
      ) : !summary ? (
        <div role="alert" className="bg-white rounded-2xl border border-rose-200 p-10 text-center text-xs text-rose-800 space-y-2">
          <AlertTriangle className="w-5 h-5 text-rose-500 mx-auto" />
          <div>{error || "Failed to load summary."}</div>
        </div>
      ) : (
        <>
          {/* Top 4 Primary Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="surface p-5">
              <div className="text-mute font-semibold uppercase text-[10px] tracking-wider">
                Total Turnover Revenue
              </div>
              <div className="text-3xl kpi-num text-accent mt-1.5">
                {formatINR(summary.revenue.total)}
              </div>
              <div className="text-ink-soft text-[11px] mt-1.5">
                Net Profit: <strong className="text-emerald-700 [html[data-theme='dark']_&]:text-[#34D399]">{formatINR(summary.profit)}</strong>
              </div>
            </div>

            <div className="surface p-5">
              <div className="text-mute font-semibold uppercase text-[10px] tracking-wider">
                Store Expenses
              </div>
              <div className="text-3xl kpi-num text-rose-700 [html[data-theme='dark']_&]:text-[#F472B6] mt-1.5">
                {formatINR(summary.expenses.total)}
              </div>
              <div className="text-ink-soft text-[11px] mt-1.5">
                Across {summary.expenses.byCategory.length} categories
              </div>
            </div>

            <div className="surface p-5">
              <div className="text-mute font-semibold uppercase text-[10px] tracking-wider">
                Active Deposit Liability
              </div>
              <div className="text-3xl kpi-num text-gold mt-1.5">
                {formatINR(summary.depositsHeld)}
              </div>
              <div className="text-ink-soft text-[11px] mt-1.5">Held in vault against rented items</div>
            </div>

            <div className="surface p-5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-mute font-semibold uppercase text-[10px] tracking-wider">
                  Garment Fleet Utilisation
                </div>
                <div className="text-3xl kpi-num text-ink mt-1.5">
                  {summary.utilisation.percent}%
                </div>
                <div className="text-ink-soft text-[11px] mt-1.5">
                  {summary.utilisation.bookedDays} booked / {summary.utilisation.availableDays} active days
                </div>
              </div>
              {/* Semi-circular Utilisation Arc Gauge */}
              <div className="shrink-0 w-24 flex flex-col items-center" aria-hidden="true">
                <svg viewBox="0 0 100 58" className="w-full h-auto overflow-visible">
                  <defs>
                    <linearGradient id="bfUtilGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#F0A66B" />
                      <stop offset="100%" stopColor="#D97B3E" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 10 50 A 40 40 0 0 1 90 50"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="9"
                    strokeLinecap="round"
                    className="text-line"
                  />
                  <path
                    d="M 10 50 A 40 40 0 0 1 90 50"
                    fill="none"
                    stroke="url(#bfUtilGrad)"
                    strokeWidth="9"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={`${Math.max(0, Math.min(100, summary.utilisation.percent))} 100`}
                  />
                </svg>
              </div>
            </div>
          </div>

          {/* Revenue Breakdown by Head */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-line-soft p-5 shadow-xs space-y-3 text-xs">
              <div className="font-bold text-[#18141E] text-sm pb-2 border-b border-line-soft flex items-center justify-between">
                <span>Revenue Breakdown by Stream</span>
                <span className="font-mono text-plum font-bold">{formatINR(summary.revenue.total)}</span>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between py-1 border-b border-[#E8E2F0]">
                  <span className="text-[#5B5566]">Base Garment Rental:</span>
                  <span className="font-mono font-bold text-[#18141E]">{formatINR(summary.revenue.rental)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#E8E2F0]">
                  <span className="text-[#5B5566]">Dry Cleaning Charges:</span>
                  <span className="font-mono font-bold text-[#18141E]">{formatINR(summary.revenue.dryClean)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#E8E2F0]">
                  <span className="text-[#5B5566]">Transit &amp; Delivery:</span>
                  <span className="font-mono font-bold text-[#18141E]">{formatINR(summary.revenue.transit)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#E8E2F0]">
                  <span className="text-[#5B5566]">Late Fees Collected:</span>
                  <span className="font-mono font-bold text-amber-700">{formatINR(summary.revenue.lateFees)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#E8E2F0]">
                  <span className="text-[#5B5566]">Damage &amp; Deep-Stain Deductions:</span>
                  <span className="font-mono font-bold text-rose-700">{formatINR(summary.revenue.damageAndCleaning)}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#5B5566]">Cancellation Retentions:</span>
                  <span className="font-mono font-bold text-[#5B5566]">{formatINR(summary.revenue.cancellationIncome)}</span>
                </div>
              </div>
            </div>

            {/* Expenses by Category */}
            <div className="bg-white rounded-2xl border border-line-soft p-5 shadow-xs space-y-3 text-xs">
              <div className="font-bold text-[#18141E] text-sm pb-2 border-b border-line-soft flex items-center justify-between">
                <span>Expenses by Category</span>
                <span className="font-mono text-rose-700 font-bold">{formatINR(summary.expenses.total)}</span>
              </div>

              {summary.expenses.byCategory.length === 0 ? (
                <EmptyState title="No expenses recorded for this period." className="py-8" />
              ) : (
                <div className="space-y-2">
                  {summary.expenses.byCategory.map((cat) => (
                    <div key={cat.category} className="flex justify-between py-1 border-b border-[#E8E2F0]">
                      <span className="text-[#5B5566] font-medium">{cat.category}</span>
                      <span className="font-mono font-bold text-[#18141E]">{formatINR(cat.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Highest Earning Physical Garments */}
          <div className="bg-white rounded-2xl border border-line-soft p-6 shadow-xs space-y-4 text-xs">
            <div className="font-bold text-[#18141E] text-sm pb-2 border-b border-line-soft flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-gold" />
                <span>Top Performing Physical Garment Assets</span>
              </div>
              <span className="text-[#8C8499] text-xs font-normal">Ranked by rental turnover</span>
            </div>

            {summary.topGarments.length === 0 ? (
              <EmptyState title="No garment rental data recorded for this period." className="py-8" />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {summary.topGarments.map((g, idx) => (
                  <div key={g.garmentId} className="p-4 bg-gold-soft rounded-xl border border-line space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-plum text-sm">{g.garmentId}</span>
                      <span className="bg-plum text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="font-bold text-[#18141E]">{g.name}</div>
                    <div className="text-[11px] text-[#5B5566]">Rented: {g.timesRented} times</div>
                    <div className="text-emerald-700 font-bold font-mono text-sm pt-1">
                      Turnover: {formatINR(g.revenue)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
