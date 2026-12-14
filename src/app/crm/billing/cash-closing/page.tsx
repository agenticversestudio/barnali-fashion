"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  BadgeAlert,
  Wallet,
  Coins,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Lock,
  Loader2,
  History,
} from "lucide-react";
import { cashApi } from "@/lib/api";
import { formatINR, formatDate } from "@/lib/utils";
import type { CashTodayDto, CashClosingDto } from "@/types/api";
import { useAuth } from "@/context/AuthContext";
import { EmptyState } from "@/components/ui/EmptyState";
import { askConfirm } from "@/lib/notify";

export default function CashClosingPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const [todayData, setTodayData] = useState<CashTodayDto | null>(null);
  const [closings, setClosings] = useState<CashClosingDto[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [actualCash, setActualCash] = useState<string>("");
  const [closingNotes, setClosingNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [showReopen, setShowReopen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [reopening, setReopening] = useState(false);

  const loadCashData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [today, history] = await Promise.all([
        cashApi.getToday(),
        cashApi.getClosings(30),
      ]);
      setTodayData(today);
      setClosings(history.closings || []);
      if (today.closed && today.closing) {
        setActualCash(String(today.closing.actualCash));
        setClosingNotes(today.closing.notes || "");
      } else {
        setActualCash(""); // never pre-fill the expected amount: the owner must count the drawer
      }
    } catch (err: any) {
      setLoadError(err?.message || "Could not load today's cash figures.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // cash endpoints are admin-only: don't call them for staff
    if (authLoading) return;
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    loadCashData();
  }, [authLoading, isAdmin, loadCashData]);

  const handleSaveClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavedMsg(null);
    const trimmed = actualCash.trim();
    if (trimmed === "") {
      setFormError("Enter the cash you counted in the drawer.");
      return;
    }
    const counted = Number(trimmed);
    if (!Number.isInteger(counted) || counted < 0) {
      setFormError("Counted cash must be a whole rupee amount, 0 or more.");
      return;
    }
    const diff = todayData ? counted - todayData.expectedCash : 0;
    const msg =
      diff === 0
        ? "Freeze today's cash closing? It cannot be edited afterwards."
        : `Drawer is ${diff > 0 ? "over" : "short"} by ${formatINR(Math.abs(diff))}. Freeze the closing anyway? It cannot be edited afterwards.`;
    if (!(await askConfirm(msg))) return;

    setSubmitting(true);
    try {
      await cashApi.close({
        actualCash: counted,
        notes: closingNotes.trim() || undefined,
      });
      await loadCashData();
      setSavedMsg("Cash closing saved and frozen for today.");
    } catch (err: any) {
      setFormError(err?.message || "Failed to save cash closing");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopen = async () => {
    const reason = reopenReason.trim();
    if (!reason) {
      setFormError("Give a reason for reopening today's cash (kept in the audit log).");
      return;
    }
    setFormError(null);
    setSavedMsg(null);
    setReopening(true);
    try {
      await cashApi.reopen(reason);
      setShowReopen(false);
      setReopenReason("");
      await loadCashData();
      setSavedMsg("Today's cash is reopened. Record the late cash, then close it again.");
    } catch (err: any) {
      setFormError(err?.message || "Could not reopen today's cash");
    } finally {
      setReopening(false);
    }
  };

  const countedNum = Number(actualCash) || 0;
  const variance = todayData ? countedNum - todayData.expectedCash : 0;
  const notCounted = !todayData?.closed && actualCash.trim() === "";
  const isBalanced = variance === 0;

  if (!authLoading && !isAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-line p-12 text-center">
        <Lock className="w-6 h-6 text-stone-400 mx-auto mb-2" />
        <div className="text-sm font-semibold text-stone-800">Owner access only</div>
        <div className="text-xs text-stone-500 mt-1">Daily cash closing can only be done by an admin account.</div>
      </div>
    );
  }

  if (loading || authLoading) {
    return (
      <div className="bg-white rounded-2xl border border-line p-12 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-plum mx-auto mb-2" />
        <div className="text-xs text-stone-500">Reconciling today&apos;s cash payments and drawer totals...</div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-12 text-center space-y-3">
        <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
        <div className="text-xs text-rose-800">{loadError}</div>
        <button
          onClick={loadCashData}
          className="px-4 min-h-10 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 md:p-6 rounded-2xl border border-line shadow-2xs">
        <div>
          <span className="eyebrow text-plum">
            Daily Financial Audit
          </span>
          <h1 className="page-title text-xl md:text-2xl mt-0.5">
            Daily Cash Drawer Closing
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            Automated reconciliation of counter cash in, security deposit refunds &amp; shop cash expenses.
          </p>
        </div>

        {todayData?.closed && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            <span>Today&apos;s Drawer Closed &amp; Frozen</span>
          </div>
        )}
      </div>

      {/* Drawer Breakdown Grid */}
      {todayData && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-surface p-4 rounded-2xl border border-line shadow-2xs">
            <span className="text-[11px] text-mute font-medium block">Opening Cash</span>
            <div className="kpi-num text-lg text-ink mt-0.5">
              {formatINR(todayData.openingCash)}
            </div>
            <span className="text-[10px] text-mute">from yesterday closing</span>
          </div>

          <div className="bg-surface p-4 rounded-2xl border border-line shadow-2xs">
            <span className="text-[11px] text-emerald-700 [html[data-theme='dark']_&]:text-[#8FC0A3] font-medium block">Cash Inflows</span>
            <div className="kpi-num text-lg text-emerald-800 [html[data-theme='dark']_&]:text-[#8FC0A3] mt-0.5">
              +{formatINR(todayData.cashIn)}
            </div>
            <span className="text-[10px] text-mute">rentals &amp; deposits in</span>
          </div>

          <div className="bg-surface p-4 rounded-2xl border border-line shadow-2xs">
            <span className="text-[11px] text-rose-700 [html[data-theme='dark']_&]:text-[#E49D97] font-medium block">Cash Outflows</span>
            <div className="kpi-num text-lg text-rose-800 [html[data-theme='dark']_&]:text-[#E49D97] mt-0.5">
              −{formatINR(todayData.cashRefunds + todayData.cashExpenses)}
            </div>
            <span className="text-[10px] text-mute">refunds + expenses</span>
          </div>

          <div className="bg-surface p-4 rounded-2xl border border-line shadow-2xs">
            <span className="text-[11px] text-ink-soft font-bold block">Expected in Drawer</span>
            <div className="kpi-num text-lg text-accent mt-0.5">
              {formatINR(todayData.expectedCash)}
            </div>
            <span className="text-[10px] text-mute">system computed</span>
          </div>
        </div>
      )}

      {/* Form: Actual Cash Counted & Verification */}
      <div className="bg-white rounded-2xl border border-line p-6 shadow-2xs space-y-4">
        <h2 className="font-bold text-stone-900 text-sm border-b border-stone-100 pb-2">
          Physical Currency Count &amp; Reconciliation
        </h2>

        <form onSubmit={handleSaveClosing} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                Actual Physical Cash Counted (₹) *
              </label>
              <input
                type="number"
                value={actualCash}
                disabled={todayData?.closed}
                onChange={(e) => setActualCash(e.target.value)}
                min={0}
                step={1}
                inputMode="numeric"
                placeholder="Count all notes in drawer..."
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono font-bold text-base text-stone-900 focus:outline-none focus:border-plum"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                Variance / Discrepancy
              </label>
              <div
                className={`p-2.5 rounded-xl border flex items-center justify-between font-mono font-bold text-sm ${
                  notCounted
                    ? "bg-stone-50 text-stone-500 border-line"
                    : isBalanced
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : variance > 0
                    ? "bg-blue-50 text-blue-900 border-blue-200"
                    : "bg-rose-50 text-rose-900 border-rose-200"
                }`}
              >
                <span>{notCounted ? "Count the drawer to see the difference" : isBalanced ? "Drawer Balanced (Exact Match)" : variance > 0 ? "Surplus Cash" : "Shortage"}</span>
                <span>{notCounted ? "—" : formatINR(variance)}</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
              Closing &amp; Currency Bundle Remarks
            </label>
            <input
              type="text"
              value={closingNotes}
              disabled={todayData?.closed}
              onChange={(e) => setClosingNotes(e.target.value)}
              placeholder="e.g. 500 x 10, 200 x 15 notes. Counted and verified by owner."
              className="w-full p-2.5 bg-ivory border border-line rounded-xl"
            />
          </div>

          {formError && (
            <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
          {savedMsg && (
            <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          {todayData?.closed && (
            <div className="pt-2 space-y-2">
              {!showReopen ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowReopen(true)}
                    className="px-4 min-h-11 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 font-semibold text-xs"
                  >
                    Reopen today&apos;s cash
                  </button>
                </div>
              ) : (
                <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 space-y-2">
                  <p className="text-[11px] text-amber-900">
                    Reopening removes today&apos;s frozen closing so late cash can be recorded. You must close it again afterwards.
                  </p>
                  <input
                    type="text"
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    maxLength={300}
                    placeholder="Reason, e.g. late balance payment after closing"
                    className="w-full p-2.5 bg-white border border-amber-200 rounded-xl"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => { setShowReopen(false); setReopenReason(""); setFormError(null); }}
                      className="px-4 min-h-11 rounded-xl border border-stone-200 bg-white text-stone-700 font-semibold text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleReopen}
                      disabled={reopening}
                      className="px-4 min-h-11 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-2"
                    >
                      {reopening && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Confirm reopen</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {!todayData?.closed && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 bg-plum hover:bg-plum-dark text-white font-bold rounded-xl shadow-xs text-xs flex items-center gap-2"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin text-gold-light" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Freeze &amp; Save Daily Closing</span>
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Past 30 Days Cash Closings History */}
      <div className="bg-white rounded-2xl border border-line p-6 shadow-2xs space-y-4">
        <h2 className="font-bold text-stone-900 text-sm flex items-center gap-2 border-b border-stone-100 pb-2">
          <History className="w-4 h-4 text-stone-500" />
          <span>Past Cash Drawer Closings Ledger ({closings.length})</span>
        </h2>

        {closings.length === 0 ? (
          <EmptyState title="No previous cash closings saved yet." className="py-8" />
        ) : (
          <div className="divide-y divide-stone-100 text-xs">
            {closings.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between">
                <div>
                  <span className="font-mono font-bold text-stone-900">{formatDate(c.date)}</span>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    Verified by: <strong className="text-stone-700">{c.verifiedBy}</strong>
                    {c.notes && <span> · {c.notes}</span>}
                  </div>
                </div>

                <div className="text-right font-mono">
                  <div className="font-bold text-stone-900">{formatINR(c.actualCash)}</div>
                  <div
                    className={`text-[10px] font-semibold ${
                      c.variance === 0
                        ? "text-emerald-700"
                        : c.variance > 0
                        ? "text-blue-700"
                        : "text-rose-700"
                    }`}
                  >
                    Var: {formatINR(c.variance)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
