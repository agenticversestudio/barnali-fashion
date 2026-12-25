"use client";
import { amountLines } from "@/lib/amounts";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Receipt,
  Printer,
  ArrowLeft,
  Calendar,
  Building2,
  Phone,
  ShieldCheck,
  CheckCircle,
  Loader2,
  MessageCircle,
  Copy,
  AlertTriangle,
} from "lucide-react";
import { bookingsApi, settingsApi } from "@/lib/api";
import { formatINR, formatDate, plural, errMsg } from "@/lib/utils";
import { formatWhatsAppReceipt, buildWhatsAppLink, NO_REFUND_POLICY_POINTS } from "@/lib/whatsappReceipt";
import type { BookingDto, SettingsDto } from "@/types/api";

function InvoiceContent() {
  const searchParams = useSearchParams();
  // older links used ?orderId=, newer ones ?bookingId=; accept both
  const queryBookingId = searchParams.get("bookingId") || searchParams.get("orderId");

  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [selectedBooking, setSelectedBooking] = useState<BookingDto | null>(null);
  const [settings, setSettings] = useState<SettingsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [printLayout, setPrintLayout] = useState<"A4" | "thermal">("A4");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function initData() {
      setLoading(true);
      setLoadError(null);
      try {
        const [bookingsRes, stg] = await Promise.all([
          bookingsApi.list({ limit: 100 }),
          settingsApi.get().catch(() => null),
        ]);
        const list = bookingsRes.items || [];
        setBookings(list);
        setSettings(stg);

        if (queryBookingId) {
          const match = list.find((b) => b.id === queryBookingId);
          if (match) {
            setSelectedBooking(match);
          } else {
            try {
              const direct = await bookingsApi.getById(queryBookingId);
              setBookings([direct, ...list]);
              setSelectedBooking(direct);
            } catch {
              if (list.length > 0) setSelectedBooking(list[0]);
            }
          }
        } else if (list.length > 0) {
          setSelectedBooking(list[0]);
        }
      } catch (err) {
        setLoadError(errMsg(err, "Could not load bookings."));
      } finally {
        setLoading(false);
      }
    }

    initData();
  }, [queryBookingId]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-line-soft p-12 text-center text-xs text-ink-soft">
        <Loader2 className="w-6 h-6 animate-spin text-plum mx-auto mb-2" />
        Loading booking invoice &amp; voucher...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-12 text-center text-xs text-rose-800 space-y-2">
        <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
        <div>{loadError}</div>
      </div>
    );
  }

  if (!selectedBooking) {
    return (
      <div className="bg-white rounded-2xl border border-line-soft p-12 text-center text-xs text-ink-soft">
        No bookings found. Create a booking first to generate an invoice.
      </div>
    );
  }

  const shopName = settings?.shopName || "BARNALI FASHION";
  const shopPhone = settings?.shopPhone || "+91 7978256488";
  const shopAddress =
    settings?.shopAddress ||
    "In front of LIC Office, Near Keshariya Restaurant, Bargarh Road, Bargarh, Odisha — 768028";

  // everything collected so far (advance + balance + deposit), so Total - Paid = Balance always adds up
  const advancePayment = selectedBooking.amountPaid;
  const latePct = settings?.lateFeePercent ?? 15;
  const returned = selectedBooking.status === "COMPLETED";
  const extraDue = selectedBooking.additionalDue || 0;

  const whatsappText = formatWhatsAppReceipt(selectedBooking, {
    shopName,
    shopPhone: settings?.shopPhone,
    shopAddress: settings?.shopAddress,
  });
  const waPhone = (selectedBooking.customer.whatsapp || selectedBooking.customer.phone || "").replace(/\D/g, "").slice(-10);
  const waHref = buildWhatsAppLink(waPhone, whatsappText);
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header controls (Hidden during print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-gold-dark font-semibold uppercase tracking-wider mb-1">
            <Receipt className="w-4 h-4 text-[var(--invoice-maroon)]" />
            <span>Official Rental Invoice &amp; Security Deposit Agreement</span>
          </div>
          <h1 className="text-2xl page-title">Invoices &amp; Receipts</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Format Toggle (Neutral Slate System) */}
          <div className="bg-surface p-1 rounded-xl border border-line flex text-xs">
            <button
              onClick={() => setPrintLayout("A4")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                printLayout === "A4" ? "bg-slate-900 text-white [html[data-theme='dark']_&]:bg-slate-100 [html[data-theme='dark']_&]:text-slate-900" : "text-ink-soft hover:text-ink"
              }`}
            >
              A4 Agreement
            </button>
            <button
              onClick={() => setPrintLayout("thermal")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                printLayout === "thermal" ? "bg-slate-900 text-white [html[data-theme='dark']_&]:bg-slate-100 [html[data-theme='dark']_&]:text-slate-900" : "text-ink-soft hover:text-ink"
              }`}
            >
              80mm Thermal Receipt
            </button>
          </div>

          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-surface border border-line hover:bg-subtle text-ink font-semibold text-xs px-3.5 min-h-10 rounded-xl flex items-center gap-1.5 transition-colors"
          >
            <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>WhatsApp</span>
          </a>
          <button
            onClick={copyText}
            className="bg-surface border border-line hover:bg-subtle text-ink-soft hover:text-ink font-semibold text-xs px-3.5 min-h-10 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Copy className="w-4 h-4" />
            <span>{copied ? "Copied" : "Copy text"}</span>
          </button>

          <button
            onClick={() => window.print()}
            className="bg-slate-900 hover:bg-slate-800 text-white [html[data-theme='dark']_&]:bg-slate-100 [html[data-theme='dark']_&]:hover:bg-white [html[data-theme='dark']_&]:text-slate-900 font-semibold text-xs px-4 min-h-10 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Print Invoice</span>
          </button>
        </div>
      </div>

      {/* Select booking dropdown (Hidden during print) */}
      <div className="no-print surface p-3 rounded-2xl flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 text-xs">
        <span className="font-bold text-ink-soft">Select Booking:</span>
        <select
          value={selectedBooking.id}
          onChange={(e) => {
            const b = bookings.find((item) => item.id === e.target.value);
            if (b) setSelectedBooking(b);
          }}
          className="p-2 bg-subtle border border-line rounded-lg font-bold text-[var(--invoice-maroon)] w-full sm:flex-1 sm:max-w-md min-w-0"
        >
          {bookings.map((b) => (
            <option key={b.id} value={b.id}>
              {b.id} — {b.customer.name} ({formatDate(b.pickupDate)} to {formatDate(b.returnDueDate)})
            </option>
          ))}
        </select>
      </div>

      {/* Printable Invoice Container */}
      {printLayout === "A4" ? (
        /* A4 Layout */
        <div className="invoice-paper bg-white text-[#111827] rounded-2xl border border-slate-200 p-4 sm:p-8 max-w-4xl mx-auto shadow-sm text-xs font-sans">
          {/* Header */}
          <div className="flex flex-col sm:flex-row print:flex-row justify-between items-start gap-3 border-b-2 border-[#7F1D1D] pb-6">
            <div>
              <div className="font-serif font-black text-2xl text-[#7F1D1D] tracking-wider uppercase">
                {shopName}
              </div>
              <div className="text-[10px] text-[#991B1B] font-bold uppercase tracking-widest mt-0.5">
                Bridal &amp; Occasion Wear Rental Studio
              </div>
              <div className="text-slate-600 mt-2 space-y-0.5 text-[11px] max-w-md">
                <div>{shopAddress}</div>
                <div>Phone / WhatsApp: {shopPhone}</div>
              </div>
            </div>

            <div className="sm:text-right print:text-right">
              <div className="font-bold text-slate-500 uppercase text-[10px] tracking-wider">
                Rental Invoice / Voucher
              </div>
              <div className="num text-lg font-mono font-bold text-[#7F1D1D] mt-0.5">
                {selectedBooking.id}
              </div>
              <div className="text-slate-600 text-[11px] mt-1">
                Date: {formatDate(selectedBooking.createdAt)}
              </div>
              <div className="mt-1">
                <span className="bg-slate-50 text-[#111827] font-bold px-2 py-0.5 rounded text-[10px] border border-slate-300">
                  Status: {selectedBooking.status}
                </span>
              </div>
            </div>
          </div>

          {/* Customer & Event Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 sm:gap-6 my-6 p-4 bg-ivory rounded-xl border border-line">
            <div>
              <div className="font-bold text-ink-soft uppercase text-[10px] mb-1">
                Customer Information
              </div>
              <div className="font-bold text-sm text-ink">{selectedBooking.customer.name}</div>
              <div className="text-ink-soft mt-0.5 font-mono">Mobile: {selectedBooking.customer.phone}</div>
              {selectedBooking.customer.city && (
                <div className="text-ink-soft text-[11px]">Location: {selectedBooking.customer.city}</div>
              )}
            </div>

            <div>
              <div className="font-bold text-ink-soft uppercase text-[10px] mb-1">
                Rental Period &amp; Event
              </div>
              <div className="font-bold text-ink">{selectedBooking.eventName || "Wedding Celebration"}</div>
              <div className="text-ink-soft mt-0.5">
                Pickup Date: <strong>{formatDate(selectedBooking.pickupDate)}</strong>
              </div>
              <div className="text-ink-soft">
                Return Due Date: <strong>{formatDate(selectedBooking.returnDueDate)}</strong> (Before 7:00 PM)
              </div>
            </div>
          </div>

          {/* Garments Table */}
          <div className="border border-line-soft rounded-xl overflow-x-auto mb-6">
            <table className="w-full min-w-[480px] text-left tabular-nums">
              <thead className="bg-gold-soft text-gold-dark font-bold uppercase text-[10px] border-b border-line-soft">
                <tr>
                  <th className="py-2.5 px-4">Item #</th>
                  <th className="py-2.5 px-3">Garment SKU</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3">Size</th>
                  <th className="py-2.5 px-3 text-right">Rental Charge</th>
                  <th className="py-2.5 px-4 text-right">Security Deposit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {selectedBooking.items.map((item, idx) => (
                  <tr key={item.garmentId}>
                    <td className="py-3 px-4 text-mute font-mono">{idx + 1}</td>
                    <td className="py-3 px-3 font-mono font-bold text-[#7F1D1D]">
                      {item.garmentId}
                    </td>
                    <td className="py-3 px-3 font-semibold text-ink">{item.name}</td>
                    <td className="py-3 px-3">
                      <span className="bg-subtle px-2 py-0.5 rounded font-bold text-[10px]">{item.size}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-ink font-mono">
                      {formatINR(item.rentalPrice)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-gold font-mono">
                      {formatINR(item.securityDeposit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Financial Calculation Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 sm:gap-6 my-6">
            {/* Rental Terms & Conditions */}
            <div className="p-4 bg-gold-soft/60 rounded-xl border border-line text-[10px] text-ink-soft space-y-1">
              <div className="font-bold text-ink uppercase text-[11px] mb-1">
                Standard Rental Terms
              </div>
              <div className="font-bold text-ink">NO REFUND POLICY</div>
              {NO_REFUND_POLICY_POINTS.map((p) => (
                <div key={p}>• {p}</div>
              ))}
              <div>• Strict return due deadline applies. Late fee: {latePct}% of rental tariff per day.</div>
              <div>• Do not machine wash or iron directly on metallic zari or stone embroidery.</div>
              <div>• Minor food stains are covered by standard dry clean; heavy rips or burns attract deduction.</div>
            </div>

            {/* Billing Totals */}
            <div className="p-4 bg-ivory rounded-xl border border-line space-y-2">
              <div className="flex justify-between font-bold text-ink-soft">
                <span>Rent:</span>
                <span className="font-mono text-ink">
                  {formatINR(amountLines(selectedBooking).rent)}
                </span>
              </div>
              {amountLines(selectedBooking).extra > 0 && (
                <div className="flex justify-between font-bold text-ink-soft">
                  <span>Extra charge (extra days):</span>
                  <span className="font-mono text-ink">{formatINR(amountLines(selectedBooking).extra)}</span>
                </div>
              )}
              {selectedBooking.dryCleanCharge > 0 && (
                <div className="flex justify-between font-bold text-ink-soft">
                  <span>Dry Clean Charge:</span>
                  <span className="font-mono text-ink">{formatINR(selectedBooking.dryCleanCharge)}</span>
                </div>
              )}
              {selectedBooking.transitCharge > 0 && (
                <div className="flex justify-between font-bold text-ink-soft">
                  <span>Transit / Delivery:</span>
                  <span className="font-mono text-ink">{formatINR(selectedBooking.transitCharge)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-gold">
                <span>Security Deposit (refundable):</span>
                <span className="font-mono">
                  {formatINR(selectedBooking.depositTotal)}
                </span>
              </div>
              <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-sm text-[#7F1D1D]">
                <span>Total:</span>
                <span className="font-mono">
                  {formatINR(selectedBooking.grandTotal)}
                </span>
              </div>
              <div className="flex justify-between text-emerald-700 font-semibold pt-1">
                <span>Received so far:</span>
                <span className="font-mono">− {formatINR(advancePayment)}</span>
              </div>
              <div className="border-t-2 border-[#7F1D1D] pt-2 flex justify-between font-black text-sm text-slate-900">
                <span>Final amount to collect:</span>
                <span className="font-mono">
                  {formatINR(selectedBooking.balanceDue)}
                </span>
              </div>
              {returned && (
                <div className="pt-2 border-t border-line space-y-1 text-[11px] font-semibold text-ink-soft">
                  {selectedBooking.lateFee > 0 && (
                    <div className="flex justify-between">
                      <span>Late fee ({plural(selectedBooking.lateDays, "day")}):</span>
                      <span className="font-mono">{formatINR(selectedBooking.lateFee)}</span>
                    </div>
                  )}
                  {selectedBooking.damageCharge > 0 && (
                    <div className="flex justify-between">
                      <span>Damage deduction:</span>
                      <span className="font-mono">{formatINR(selectedBooking.damageCharge)}</span>
                    </div>
                  )}
                  {selectedBooking.cleaningCharge > 0 && (
                    <div className="flex justify-between">
                      <span>Cleaning deduction:</span>
                      <span className="font-mono">{formatINR(selectedBooking.cleaningCharge)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-emerald-700">
                    <span>Deposit refund:</span>
                    <span className="font-mono">{formatINR(selectedBooking.refundAmount)}</span>
                  </div>
                  {extraDue > 0 && (
                    <div className="flex justify-between text-rose-700">
                      <span>Extra amount due:</span>
                      <span className="font-mono">{formatINR(extraDue)}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Signature Signoff */}
          <div className="pt-8 border-t border-line-soft grid grid-cols-2 gap-4 sm:gap-10 text-center text-xs">
            <div>
              <div className="h-10 border-b border-gray-400"></div>
              <div className="font-bold text-ink mt-1">Customer Signature</div>
              <div className="text-[10px] text-ink-soft">I agree to the rental terms &amp; deposit policy</div>
            </div>
            <div>
              <div className="h-10 border-b border-gray-400"></div>
              <div className="font-bold text-[#7F1D1D] mt-1">Authorized Signatory — {shopName}</div>
              <div className="text-[10px] text-ink-soft">Bargarh, Odisha Flagship Store</div>
            </div>
          </div>
        </div>
      ) : (
        /* 80mm Thermal Receipt Layout */
        <div className="thermal-receipt bg-white p-4 rounded-xl border border-line shadow-sm max-w-[80mm] mx-auto text-black font-mono text-[11px] leading-tight space-y-2">
          <div className="text-center pb-2 border-b border-dashed border-gray-400">
            <div className="font-bold text-sm uppercase">{shopName}</div>
            <div className="text-[9px]">CLOTHING &amp; BRIDAL RENTAL</div>
            <div className="text-[9px]">{shopPhone}</div>
            <div className="mt-1 font-bold">RECEIPT: {selectedBooking.id}</div>
            <div className="text-[9px]">{formatDate(selectedBooking.createdAt)}</div>
          </div>

          <div className="py-1 border-b border-dashed border-gray-400 space-y-0.5 text-[10px]">
            <div>Cust: {selectedBooking.customer.name}</div>
            <div>Ph: {selectedBooking.customer.phone}</div>
            <div>Pickup: {formatDate(selectedBooking.pickupDate)}</div>
            <div>Return: {formatDate(selectedBooking.returnDueDate)}</div>
          </div>

          <div className="py-1 border-b border-dashed border-gray-400 space-y-1 text-[10px]">
            {selectedBooking.items.map((i) => (
              <div key={i.garmentId} className="flex justify-between">
                <span>{i.garmentId} ({i.size})</span>
                <span>{formatINR(i.rentalPrice)}</span>
              </div>
            ))}
          </div>

          <div className="py-1 border-b border-dashed border-gray-400 space-y-0.5 text-[10px]">
            <div className="flex justify-between">
              <span>Rent:</span>
              <span>{formatINR(amountLines(selectedBooking).rent)}</span>
            </div>
            {amountLines(selectedBooking).extra > 0 && (
              <div className="flex justify-between">
                <span>Extra charge:</span>
                <span>{formatINR(amountLines(selectedBooking).extra)}</span>
              </div>
            )}
            {selectedBooking.dryCleanCharge > 0 && (
              <div className="flex justify-between">
                <span>Dry Clean:</span>
                <span>{formatINR(selectedBooking.dryCleanCharge)}</span>
              </div>
            )}
            {selectedBooking.transitCharge > 0 && (
              <div className="flex justify-between">
                <span>Delivery:</span>
                <span>{formatINR(selectedBooking.transitCharge)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold">
              <span>Security Deposit (refundable):</span>
              <span>{formatINR(selectedBooking.depositTotal)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Total:</span>
              <span>{formatINR(selectedBooking.grandTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>Received:</span>
              <span>− {formatINR(advancePayment)}</span>
            </div>
            <div className="flex justify-between font-bold text-xs pt-1 border-t border-line">
              <span>Final amount to collect:</span>
              <span>{formatINR(selectedBooking.balanceDue)}</span>
            </div>
            {returned && (
              <>
                <div className="flex justify-between">
                  <span>Deposit Refund:</span>
                  <span>{formatINR(selectedBooking.refundAmount)}</span>
                </div>
                {extraDue > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>Extra Due:</span>
                    <span>{formatINR(extraDue)}</span>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="text-center pt-2 text-[9px] text-ink-soft">
            <div>Keep this receipt safe for deposit refund at return check-in.</div>
            <div className="mt-1 font-bold">Dhanyabad! Visit Again.</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-mute">Loading invoice data...</div>}>
      <InvoiceContent />
    </Suspense>
  );
}
