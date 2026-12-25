"use client";

import React, { useState, useEffect } from "react";
import { X, CheckCircle2, Loader2, IndianRupee, AlertCircle } from "lucide-react";
import { bookingsApi } from "@/lib/api";
import { formatINR, errMsg } from "@/lib/utils";
import type { BookingDto, PayMode } from "@/types/api";
import { notify } from "@/lib/notify";

interface AddPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updated: BookingDto) => void;
  booking: BookingDto;
  initialKind?: "BALANCE" | "DEPOSIT" | "EXTRA" | "REFUND";
  initialAmount?: number;
}

export function AddPaymentModal({
  isOpen,
  onClose,
  onSuccess,
  booking,
  initialKind,
  initialAmount,
}: AddPaymentModalProps) {
  const isCompleted = booking.status === "COMPLETED";
  const defaultKind: "BALANCE" | "DEPOSIT" | "EXTRA" | "REFUND" =
    initialKind || (isCompleted ? (booking.depositStatus === "HELD" && booking.refundAmount > 0 ? "REFUND" : "EXTRA") : "BALANCE");

  const [kind, setKind] = useState<"BALANCE" | "DEPOSIT" | "EXTRA" | "REFUND">(defaultKind);
  const [mode, setMode] = useState<PayMode>("CASH");
  const [amount, setAmount] = useState<number>(0);
  const [note, setNote] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRefund = kind === "REFUND";
  const isExtra = kind === "EXTRA";

  // Maximum allowable amount for this transaction
  const maxAllowed = isRefund
    ? booking.refundAmount
    : isCompleted
    ? booking.additionalDue
    : booking.balanceDue;

  useEffect(() => {
    const targetKind = initialKind || (isCompleted ? (booking.depositStatus === "HELD" && booking.refundAmount > 0 ? "REFUND" : "EXTRA") : "BALANCE");
    setKind(targetKind);

    if (targetKind === "REFUND") {
      setAmount(booking.refundAmount);
      setNote("Deposit refund paid to customer");
    } else if (initialAmount !== undefined && initialAmount > 0) {
      setAmount(initialAmount);
      setNote(
        isCompleted
          ? "Extra amount collected after return settlement"
          : "Balance payment collected at counter"
      );
    } else {
      setAmount(targetKind === "EXTRA" ? booking.additionalDue : booking.balanceDue);
      setNote(
        isCompleted
          ? "Extra amount collected after return settlement"
          : "Balance payment collected at counter"
      );
    }
    setError(null);
  }, [booking, initialAmount, initialKind, isCompleted]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) {
      setError("Amount must be greater than ₹0");
      return;
    }
    if (isRefund && amount !== booking.refundAmount) {
      setError(`Refund amount must match the exact pending refund of ${formatINR(booking.refundAmount)}`);
      return;
    }
    if (!isRefund && amount > maxAllowed) {
      setError(`Amount cannot exceed the remaining due of ${formatINR(maxAllowed)}`);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const updated = await bookingsApi.addPayment(booking.id, {
        kind,
        amount,
        mode,
        note: note.trim() || undefined,
      });

      if (isRefund) {
        notify(`Deposit refund of ${formatINR(amount)} paid successfully via ${mode}!`);
      } else {
        notify(`Payment of ${formatINR(amount)} recorded successfully via ${mode}!`);
      }
      onSuccess(updated);
      onClose();
    } catch (err) {
      console.error("Failed to record payment/refund:", err);
      setError(errMsg(err, "Failed to process payment"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-black/50 backdrop-blur-xs animate-in fade-in">
      <div className="bg-surface rounded-2xl max-w-md w-full border border-line shadow-2xl flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-hidden">
        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between p-4 sm:p-5 border-b border-line">
          <div>
            <span className="num text-xs text-accent font-bold">
              {booking.id}
            </span>
            <h3 className="section-title text-lg">
              {isRefund
                ? "Pay Deposit Refund"
                : isExtra
                ? "Add payment → Extra"
                : "Record Customer Payment"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-mute hover:text-ink hover:bg-subtle cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 text-xs">
          <div className="overflow-y-auto flex-1 p-4 sm:p-5 space-y-4">
            {error && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Booking Summary Box */}
            <div className="p-3 bg-subtle border border-line rounded-xl space-y-1 text-ink-soft">
              <div>
                Customer: <strong className="text-ink">{booking.customer.name}</strong> ({booking.customer.phone})
              </div>
              <div>
                Status: <strong className="num text-accent">{booking.status}</strong>
              </div>
              <div className="pt-1 flex items-center justify-between border-t border-line text-ink font-semibold">
              <span>
                {isRefund
                  ? "Pending Deposit Refund to Customer:"
                  : isCompleted
                  ? "Total Amount Client Owes:"
                  : "Final amount to collect:"}
              </span>
              <span
                className={`font-mono font-bold text-sm ${
                  isRefund ? "text-amber-800" : "text-rose-700"
                }`}
              >
                {formatINR(maxAllowed)}
              </span>
            </div>
          </div>

          {/* Payment Kind */}
          <div>
            <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
              Transaction Kind *
            </label>
            {isRefund ? (
              <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl text-amber-900 font-bold text-xs flex items-center justify-between">
                <span>REFUND (Payout of held security deposit)</span>
                <span className="text-[10px] bg-amber-600 text-white px-2 py-0.5 rounded font-mono">
                  REFUND
                </span>
              </div>
            ) : isExtra ? (
              <div className="p-2.5 bg-rose-50/70 border border-rose-200 rounded-xl text-rose-900 font-bold text-xs flex items-center justify-between">
                <span>EXTRA (Amount owed after return settlement)</span>
                <span className="text-[10px] bg-rose-600 text-white px-2 py-0.5 rounded font-mono">
                  EXTRA
                </span>
              </div>
            ) : (
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as Parameters<typeof setKind>[0])}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-semibold"
              >
                <option value="BALANCE">BALANCE (Rental balance collected)</option>
                <option value="DEPOSIT">DEPOSIT (Security deposit collected)</option>
              </select>
            )}
          </div>

          {/* Payment Mode */}
          <div>
            <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
              {isRefund ? "Refund Payment Mode Given *" : "Payment Mode Received *"}
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as PayMode)}
              className="w-full p-2.5 bg-ivory border border-line rounded-xl font-semibold"
            >
              <option value="CASH">Cash (From Till / Counter Drawer)</option>
              <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
              {!isRefund && <option value="CARD">Card POS Swiped</option>}
              <option value="BANK_TRANSFER">Bank Transfer / IMPS / NEFT</option>
            </select>
          </div>

          {/* Amount Input */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-bold text-stone-700 uppercase">
                {isRefund ? "Refund Amount (₹) *" : "Amount Received (₹) *"}
              </label>
              {!isRefund && (
                <button
                  type="button"
                  onClick={() => setAmount(maxAllowed)}
                  className="text-[10px] text-gold-dark hover:underline font-semibold cursor-pointer"
                >
                  Fill Full Amount ({formatINR(maxAllowed)})
                </button>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft font-bold">
                ₹
              </span>
              <input
                type="number"
                min="1"
                max={maxAllowed}
                value={amount || ""}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
                readOnly={isRefund}
                placeholder="0"
                className={`w-full pl-7 pr-3 py-2.5 border rounded-xl font-mono font-bold text-sm text-ink focus:outline-hidden ${
                  isRefund
                    ? "bg-amber-50/50 border-amber-300 cursor-not-allowed text-amber-900"
                    : "bg-white border-line focus:border-plum"
                }`}
                required
              />
            </div>
            {isRefund && (
              <p className="text-[10px] text-amber-800 mt-1">
                Server requires exact pending refund of {formatINR(booking.refundAmount)}.
              </p>
            )}
          </div>

          {/* Note Input */}
          <div>
            <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
              Internal Note / Remarks (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isRefund
                  ? "e.g. Deposit refunded to customer via UPI"
                  : "e.g. Received by counter manager, settled in full"
              }
              className="w-full p-2.5 bg-subtle border border-line rounded-xl font-medium text-ink"
            />
          </div>
          </div>

          {/* Pinned Footer */}
          <div className="shrink-0 flex items-center gap-3 p-4 sm:p-5 border-t border-line bg-surface">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 py-2.5 rounded-xl border border-line text-ink-soft font-semibold text-xs hover:bg-subtle cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || amount <= 0}
              className={`flex-1 py-2.5 font-semibold rounded-xl text-xs shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                isRefund
                  ? "bg-amber-700 hover:bg-amber-800 text-white"
                  : "btn-handover"
              }`}
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{isRefund ? "Pay Deposit Refund" : "Record Payment"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
