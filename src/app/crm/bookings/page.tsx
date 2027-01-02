"use client";

import { LoadError, loadErrorMessage } from "@/components/ui/LoadError";
import React, { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ClipboardList,
  Search,
  Plus,
  Calendar,
  Phone,
  MessageCircle,
  Clock,
  AlertTriangle,
  CheckCircle2,
  X,
  FileText,
  RotateCcw,
  Sparkles,
  MapPin,
  ChevronRight,
  ChevronDown,
  Loader2,
  Wallet,
  ShieldCheck,
  Ban,
} from "lucide-react";
import { bookingsApi, settingsApi, invalidateClientCache } from "@/lib/api";
import { formatINR, formatDate, plural, errMsg } from "@/lib/utils";
import { todayIST, daysBetween } from "@/lib/dates";
import { formatWhatsAppReceipt, buildWhatsAppLink } from "@/lib/whatsappReceipt";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CostumePhotoPreview } from "@/components/ui/CostumePhotoPreview";
import { EmptyState } from "@/components/ui/EmptyState";
import type { BookingDto, BookingStatus, PayMode, Settlement, NextAction } from "@/types/api";
import { useAuth } from "@/context/AuthContext";
import { PhotoCapture } from "@/components/operations/PhotoCapture";
import { AddPaymentModal } from "@/components/operations/AddPaymentModal";
import { AmountBlock } from "@/components/booking/AmountBlock";
import { SettlementBlock } from "@/components/booking/SettlementBlock";
import { amountLines } from "@/lib/amounts";
import { notify, askConfirm, askMasterCode } from "@/lib/notify";

function BookingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAdmin } = useAuth();

  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [urgencyFilter, setUrgencyFilter] = useState<"ALL" | "OVERDUE" | "NEXT_7_DAYS" | "THIS_MONTH">("ALL");
  const [groupMode, setGroupMode] = useState<"CHRONOLOGICAL" | "CUSTOMER">("CHRONOLOGICAL");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Selected Booking for Details Modal
  const [selectedOrder, setSelectedOrder] = useState<BookingDto | null>(null);

  // --- HANDOVER / PICKUP MODAL STATE ---
  const [handoverBooking, setHandoverBooking] = useState<BookingDto | null>(null);
  const [handoverCondition, setHandoverCondition] = useState("");
  const [handoverPayMode, setHandoverPayMode] = useState<PayMode>("CASH");
  const [submittingHandover, setSubmittingHandover] = useState(false);
  const [handoverPhotoIds, setHandoverPhotoIds] = useState<string[]>([]);

  // --- RETURN & SETTLEMENT MODAL STATE ---
  const [returnBooking, setReturnBooking] = useState<BookingDto | null>(null);
  const [actualReturnDate, setActualReturnDate] = useState("");
  const [damageCharge, setDamageCharge] = useState<number>(0);

  useEffect(() => {
    setActualReturnDate(todayIST());
  }, []);

  const [cleaningCharge, setCleaningCharge] = useState<number>(0);
  const [returnNotes, setReturnNotes] = useState("");
  const [nextAction, setNextAction] = useState<NextAction>("AVAILABLE");
  const [vendorName, setVendorName] = useState("");
  // Vendor starts blank; the owner's default care vendor (Settings) fills it in when set.
  useEffect(() => {
    settingsApi.get().then((s) => {
      if (s.defaultCareVendor) setVendorName((v) => v || s.defaultCareVendor);
    }).catch(() => {});
  }, []);
  const [refundPayMode, setRefundPayMode] = useState<"CASH" | "UPI" | "BANK_TRANSFER">("CASH");
  const [settlementResult, setSettlementResult] = useState<Settlement | null>(null);
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const [returnPhotoIds, setReturnPhotoIds] = useState<string[]>([]);

  // WhatsApp Slip Preview Modal
  const [whatsappReceipt, setWhatsappReceipt] = useState<string | null>(null);

  // Add Payment Modal State
  const [paymentModalBooking, setPaymentModalBooking] = useState<BookingDto | null>(null);
  const [paymentModalKind, setPaymentModalKind] = useState<"BALANCE" | "DEPOSIT" | "EXTRA" | "REFUND">("BALANCE");

  // Owner only: remove a booking and its payments for good. Needs the 4-digit Master Delete Code.
  const deleteBookingForever = async (b: BookingDto) => {
    const paid = (b.payments || []).length;
    const code = await askMasterCode(
      `Permanently delete ${b.id} (${b.customer.name})?\nThis removes the booking and its ${paid} payment record${paid === 1 ? "" : "s"} for good. It cannot be undone.`,
    );
    if (!code) return;
    try {
      const r = await bookingsApi.remove(b.id, code);
      setSelectedOrder(null);
      notify(`Booking deleted${r.sheetSynced ? "" : ". The Google Sheet will update at the next nightly sync."}`, "ok");
      await loadBookings();
    } catch (err) {
      notify(errMsg(err, "Could not delete the booking"));
    }
  };

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const filter = {
        status: statusFilter !== "ALL" ? (statusFilter as BookingStatus) : undefined,
        q: searchTerm.trim() || undefined,
      };
      invalidateClientCache("bookings"); // opening or refreshing Orders always shows what other staff booked a moment ago
      // Open bookings are always loaded in full; history views show the latest 100 (search finds older ones).
      const res =
        statusFilter === "CONFIRMED" || statusFilter === "OUT_ON_RENT"
          ? await bookingsApi.listAll(filter)
          : await bookingsApi.list({ ...filter, limit: 100 });
      setBookings(res.items || []);
    } catch (err) {
      console.error("Failed to load bookings:", err);
      setLoadError(loadErrorMessage(err, "Could not load orders."));
    } finally {
      setLoading(false);
    }
  }, [searchTerm, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadBookings();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadBookings]);

  // Deep link checks (e.g. orderId query param)
  useEffect(() => {
    const orderIdParam = searchParams.get("orderId");
    const filterParam = searchParams.get("filter");
    const qParam = searchParams.get("q");
    if (qParam) setSearchTerm(qParam);
    if (filterParam === "overdue") {
      setUrgencyFilter("OVERDUE");
    } else if (filterParam === "today") {
      setUrgencyFilter("NEXT_7_DAYS");
      setStatusFilter("CONFIRMED");
    }
    if (orderIdParam) {
      bookingsApi.getById(orderIdParam).then((b) => setSelectedOrder(b)).catch(() => { });
    }
  }, [searchParams]);

  // Execute Handover Pickup
  const handleExecuteHandover = async () => {
    if (!handoverBooking) return;
    setSubmittingHandover(true);

    try {
      const payments =
        handoverBooking.balanceDue > 0
          ? [
            {
              kind: "BALANCE" as const,
              amount: handoverBooking.balanceDue,
              mode: handoverPayMode,
              note: "Balance collected at store handover",
            },
          ]
          : undefined;

      const updated = await bookingsApi.pickup(handoverBooking.id, {
        handoverCondition: handoverCondition.trim() || undefined,
        photoIds: handoverPhotoIds.length > 0 ? handoverPhotoIds : undefined,
        payments,
      });

      setHandoverPhotoIds([]);
      setHandoverBooking(null);
      await loadBookings();

      // Trigger WhatsApp handover message
      const cleanPhone = updated.customer.phone.replace(/\D/g, "").slice(-10);
      const msg =
        `*BARNALI FASHION — HANDOVER RECEIPT*\n` +
        `Order ID: ${updated.id}\n` +
        `Customer: ${updated.customer.name}\n` +
        `Costumes: ${updated.items.map((i) => `${i.name} (${i.garmentId})`).join(", ")}\n` +
        (handoverCondition.trim() ? `Condition: ${handoverCondition.trim()}\n` : "") +
        `Return Due Date: ${updated.returnDueDate}\n` +
        `-------------------------\n` +
        `Deposit Held: ₹${updated.depositTotal}\n` +
        `Balance Paid: ₹${handoverBooking.balanceDue} (${handoverPayMode})\n` +
        `-------------------------\n` +
        `Note: Late return incurs 15% daily fee. Thank you!`;

      setWhatsappReceipt(msg);
    } catch (err) {
      notify(errMsg(err, "Failed to complete pickup handover"));
    } finally {
      setSubmittingHandover(false);
    }
  };

  // Execute Return Settlement
  const handleExecuteReturn = async () => {
    if (!returnBooking) return;
    if ((nextAction === "DRY_CLEAN" || nextAction === "REPAIR") && !vendorName.trim()) {
      notify("Enter the care vendor (dry cleaner or tailor) before sending the outfit.", "error");
      return;
    }
    setSubmittingReturn(true);

    try {
      const itemsPayload = returnBooking.items.map((i) => ({
        garmentId: i.garmentId,
        nextAction,
        vendorName: nextAction === "DRY_CLEAN" || nextAction === "REPAIR" ? vendorName.trim() : undefined,
      }));

      const res = await bookingsApi.return(returnBooking.id, {
        actualReturnDate,
        damageCharge: Number(damageCharge) || 0,
        cleaningCharge: Number(cleaningCharge) || 0,
        notes: returnNotes.trim() || undefined,
        items: itemsPayload,
        refund: {
          pay: true,
          mode: refundPayMode,
        },
        photoIds: returnPhotoIds.length > 0 ? returnPhotoIds : undefined,
      });

      setReturnPhotoIds([]);
      setSettlementResult(res.settlement);
      setReturnBooking(null);
      await loadBookings();

      const bCustomer = res.booking.customer.name;
      const bDeposit = res.booking.depositTotal;
      const s = res.settlement;

      const msg =
        `*BARNALI FASHION — RETURN RECEIPT*\n` +
        `Customer: ${bCustomer}\n` +
        `Order ID: ${res.booking.id}\n` +
        `Return Date: ${actualReturnDate}\n` +
        `Late Days: ${s.lateDays} days (Late Fee: ₹${s.lateFee})\n` +
        `Damage / Cleaning: ₹${s.deductions - s.lateFee}\n` +
        `-------------------------\n` +
        `Security Deposit: ₹${bDeposit}\n` +
        `*Net Refund Paid: ₹${s.refund}* (${refundPayMode})\n` +
        (s.additionalDue > 0 ? `*Additional Due Owed: ₹${s.additionalDue}*\n` : "") +
        `Thank you for renting with Barnali Fashion, Bargarh!`;

      setWhatsappReceipt(msg);
    } catch (err) {
      notify(errMsg(err, "Failed to settle return"));
    } finally {
      setSubmittingReturn(false);
    }
  };

  /** Close the details modal and drop ?orderId so the same order can be opened again from an alert / search. */
  const closeDetails = () => {
    setSelectedOrder(null);
    if (searchParams.get("orderId")) router.replace("/crm/bookings");
  };

  // Reschedule (admin only)
  const [cancelOrder, setCancelOrder] = useState<BookingDto | null>(null);
  const [cnReason, setCnReason] = useState("");
  const [cnRefund, setCnRefund] = useState("");
  const [cnMode, setCnMode] = useState<PayMode>("CASH");
  const [cnBusy, setCnBusy] = useState(false);
  const [cnError, setCnError] = useState<string | null>(null);
  const [editOrder, setEditOrder] = useState<BookingDto | null>(null);
  const [edName, setEdName] = useState("");
  const [edDate, setEdDate] = useState("");
  const [edNotes, setEdNotes] = useState("");
  const [edError, setEdError] = useState<string | null>(null);
  const [edSaving, setEdSaving] = useState(false);
  // owner: rent, deposit and (if switched on) extra-day charge per costume. All typed as text; the total is shown live.
  type EdPlan = { rent: string; days: string; extra: string; dep: string };
  const [edRent, setEdRent] = useState<Record<string, EdPlan>>({});
  const [edExtraOn, setEdExtraOn] = useState(false);
  const [edInc, setEdInc] = useState(3); // the shop's starting "days covered" (Settings)
  const [edPct, setEdPct] = useState(20);
  const edDays = (b: BookingDto) => daysBetween(b.pickupDate, b.returnDueDate) + 1;
  const isNum = (t: string) => /^\d+$/.test(t.trim());
  const edTotal = (b: BookingDto, id: string) => {
    const p = edRent[id];
    if (!p || !isNum(p.rent)) return NaN;
    if (!edExtraOn) return Number(p.rent);
    if (!isNum(p.days) || !isNum(p.extra)) return NaN;
    return Number(p.rent) + Number(p.extra) * Math.max(0, edDays(b) - Number(p.days));
  };
  const openEditDetails = (b: BookingDto) => {
    settingsApi.get().then((s) => { setEdPct(s.extraDayPercent); setEdInc(s.includedDays); }).catch(() => {});
    // a booking with a saved plan opens with that plan; an older one opens with its final rent as a flat rent (extra days off)
    setEdExtraOn(b.items.some((i) => (i.plan?.extraPerDay ?? 0) > 0));
    setEdRent(Object.fromEntries(b.items.map((i) => [i.garmentId, i.plan
      ? { rent: String(i.plan.baseRent), days: String(i.plan.includedDays), extra: String(i.plan.extraPerDay), dep: String(i.securityDeposit) }
      : { rent: String(i.rentalPrice), days: String(edInc), extra: String(Math.round((i.rentalPrice * edPct) / 100)), dep: String(i.securityDeposit) }])));
    setEditOrder(b);
    setEdName(b.eventName);
    setEdDate(b.eventDate);
    setEdNotes(b.notes ?? "");
    setEdError(null);
  };
  const submitEditDetails = async () => {
    if (!editOrder) return;
    if (!edName.trim()) { setEdError("Event name is required."); return; }
    // owner: only what was actually changed is sent
    const rentalPlans: Record<string, { baseRent: number; includedDays: number; extraPerDay: number }> = {};
    const deposits: Record<string, number> = {};
    if (isAdmin && editOrder.status !== "COMPLETED") {
      for (const i of editOrder.items) {
        const e = edRent[i.garmentId];
        const n = edTotal(editOrder, i.garmentId);
        if (!Number.isInteger(n) || n < 0) { setEdError(`Check the rent${edExtraOn ? ", days covered and extra day charge" : ""} of ${i.garmentId} (whole rupees, 0 or more).`); return; }
        if (!isNum(e.dep)) { setEdError(`Check the security deposit of ${i.garmentId} (whole rupees, 0 or more).`); return; }
        const plan = edExtraOn
          ? { baseRent: Number(e.rent), includedDays: Number(e.days), extraPerDay: Number(e.extra) }
          : { baseRent: Number(e.rent), includedDays: i.plan?.includedDays ?? edInc, extraPerDay: 0 };
        if (plan.includedDays < 1 || plan.includedDays > 30) { setEdError(`Days covered of ${i.garmentId} must be 1 to 30.`); return; }
        const same = i.plan && i.plan.baseRent === plan.baseRent && i.plan.includedDays === plan.includedDays && i.plan.extraPerDay === plan.extraPerDay;
        if (n !== i.rentalPrice || (i.plan && !same)) rentalPlans[i.garmentId] = plan;
        if (Number(e.dep) !== i.securityDeposit) deposits[i.garmentId] = Number(e.dep);
      }
    }
    setEdSaving(true);
    setEdError(null);
    try {
      const updated = await bookingsApi.update(editOrder.id, {
        eventName: edName.trim(), eventDate: edDate, notes: edNotes.trim(),
        ...(Object.keys(rentalPlans).length ? { rentalPlans } : {}),
        ...(Object.keys(deposits).length ? { deposits } : {}),
      });
      setEditOrder(null);
      setSelectedOrder(updated);
      await loadBookings();
    } catch (err) {
      setEdError(errMsg(err, "Could not save changes"));
    } finally {
      setEdSaving(false);
    }
  };
  const [rescheduleOrder, setRescheduleOrder] = useState<BookingDto | null>(null);
  const [rsPickup, setRsPickup] = useState("");
  const [rsReturn, setRsReturn] = useState("");
  const [rsReason, setRsReason] = useState("");
  const [rsError, setRsError] = useState<string | null>(null);
  const [rsSaving, setRsSaving] = useState(false);

  const openReschedule = (b: BookingDto) => {
    setRescheduleOrder(b);
    setRsPickup(b.pickupDate);
    setRsReturn(b.returnDueDate);
    setRsReason("");
    setRsError(null);
  };

  const submitReschedule = async () => {
    if (!rescheduleOrder) return;
    if (!rsReason.trim()) {
      setRsError("Give a reason (kept in the audit log).");
      return;
    }
    if (rsReturn < rsPickup) {
      setRsError("Return date cannot be before the pickup date.");
      return;
    }
    setRsSaving(true);
    setRsError(null);
    try {
      const updated = await bookingsApi.reschedule(rescheduleOrder.id, {
        pickupDate: rsPickup,
        returnDueDate: rsReturn,
        reason: rsReason.trim(),
      });
      setRescheduleOrder(null);
      setSelectedOrder(updated);
      await loadBookings();
    } catch (err) {
      setRsError(errMsg(err, "Could not reschedule this booking"));
    } finally {
      setRsSaving(false);
    }
  };

  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const copyReceipt = async () => {
    if (!whatsappReceipt) return;
    try {
      await navigator.clipboard.writeText(whatsappReceipt);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2000);
    } catch {
      setCopiedReceipt(false);
    }
  };

  // Undo a handover done by mistake (Admin Only)
  const [undoBusy, setUndoBusy] = useState(false);
  const submitUndoPickup = async (b: BookingDto) => {
    if (undoBusy) return;
    const ok = await askConfirm(
      `Undo handover of ${b.id}? The outfits go back to Available and the order returns to Confirmed. Money already collected stays on the order.`,
    );
    if (!ok) return;
    setUndoBusy(true);
    try {
      await bookingsApi.undoPickup(b.id, { reason: "Handover done by mistake" });
      closeDetails();
      await loadBookings();
      notify("Handover undone. The order is Confirmed again.", "ok");
    } catch (err) {
      notify(errMsg(err, "Could not undo the handover."));
    } finally {
      setUndoBusy(false);
    }
  };

  // Cancel Booking (Admin Only): the owner decides how much of the advance goes back to the customer.
  const openCancel = (b: BookingDto) => {
    setCancelOrder(b);
    setCnReason("");
    setCnRefund("");
    setCnMode("CASH");
    setCnError(null);
  };
  const submitCancel = async () => {
    if (!cancelOrder) return;
    const refund = cnRefund.trim() === "" ? 0 : Number(cnRefund);
    if (!Number.isInteger(refund) || refund < 0) return setCnError("Refund must be a whole rupee amount (0 if nothing is returned).");
    const rentReceived = cancelOrder.amountPaid - amountLines(cancelOrder).depositPaid;
    if (refund > rentReceived) return setCnError(`Only ₹${rentReceived} of rent advance was received, so you cannot give back more than that. The security deposit is returned in full on its own.`);
    setCnBusy(true);
    setCnError(null);
    try {
      await bookingsApi.cancel(cancelOrder.id, {
        reason: cnReason.trim() || undefined,
        refundAdvance: refund > 0 ? { amount: refund, mode: cnMode } : undefined,
        depositRefundMode: cnMode,
      });
      setCancelOrder(null);
      closeDetails();
      await loadBookings();
      const dep = amountLines(cancelOrder).depositPaid;
      notify(`Booking cancelled.${dep > 0 ? ` Security deposit ₹${dep} returned.` : ""} ${refund > 0 ? `Rent advance ₹${refund} given back.` : "Rent advance kept."}`.trim(), "ok");
    } catch (err) {
      setCnError(errMsg(err, "Failed to cancel booking"));
    } finally {
      setCnBusy(false);
    }
  };

  const todayStr = todayIST();

  const getUrgencyMeta = useCallback(
    (b: BookingDto) => {
      if (b.status === "COMPLETED" || b.status === "CANCELLED") {
        return { label: null as string | null, isOverdue: false, isFarFuture: false };
      }
      if (b.status === "OUT_ON_RENT") {
        const d = daysBetween(todayStr, b.returnDueDate);
        if (b.isOverdue || d < 0) {
          return { label: `Overdue ${Math.max(1, Math.abs(d))}d`, isOverdue: true, isFarFuture: false };
        }
        if (d === 0) return { label: "Return today", isOverdue: false, isFarFuture: false };
        return { label: `Due back ${d}d`, isOverdue: false, isFarFuture: false };
      }
      const d = daysBetween(todayStr, b.pickupDate);
      if (d < 0) return { label: `Missed ${Math.abs(d)}d`, isOverdue: true, isFarFuture: false };
      if (d === 0) return { label: "Pickup today", isOverdue: false, isFarFuture: false };
      if (d <= 7) return { label: `In ${d}d`, isOverdue: false, isFarFuture: false };
      return { label: `In ${d}d`, isOverdue: false, isFarFuture: d > 30 };
    },
    [todayStr]
  );

  const visibleBookings = useMemo(() => {
    const thisMonthPrefix = todayStr.slice(0, 7);
    return [...bookings]
      .filter((b) => {
        if (urgencyFilter === "OVERDUE") return getUrgencyMeta(b).isOverdue;
        if (urgencyFilter === "NEXT_7_DAYS") {
          if (b.status === "COMPLETED" || b.status === "CANCELLED") return false;
          const d = daysBetween(todayStr, b.pickupDate);
          return d >= 0 && d <= 7;
        }
        if (urgencyFilter === "THIS_MONTH") {
          return b.pickupDate.startsWith(thisMonthPrefix);
        }
        return true;
      })
      .sort((a, b) => a.pickupDate.localeCompare(b.pickupDate));
  }, [bookings, urgencyFilter, todayStr, getUrgencyMeta]);

  const groupedBookings = useMemo(() => {
    const map = new Map<string, { key: string; title: string; subtitle?: string; items: BookingDto[] }>();
    for (const b of visibleBookings) {
      if (groupMode === "CHRONOLOGICAL") {
        const ym = b.pickupDate.slice(0, 7);
        if (!map.has(ym)) {
          const dt = new Date(`${ym}-01T00:00:00`);
          const label = Number.isNaN(dt.getTime())
            ? ym
            : dt.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
          map.set(ym, { key: ym, title: label, items: [] });
        }
        map.get(ym)!.items.push(b);
      } else {
        const cleanPhone = b.customer.phone.replace(/\D/g, "").slice(-10) || b.customer.id;
        if (!map.has(cleanPhone)) {
          map.set(cleanPhone, {
            key: cleanPhone,
            title: b.customer.name,
            subtitle: `+91 ${cleanPhone}`,
            items: [],
          });
        }
        map.get(cleanPhone)!.items.push(b);
      }
    }
    return Array.from(map.values()).map((g) => ({
      ...g,
      pendingBalance: g.items.reduce(
        (sum, item) => sum + (item.status === "CANCELLED" ? 0 : Math.max(0, item.balanceDue)),
        0
      ),
    }));
  }, [visibleBookings, groupMode]);

  const toggleGroup = (key: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  const compactDep = (n: number) =>
    n >= 1000 && n % 1000 === 0 ? `₹${n / 1000}k` : formatINR(n);

  const shortDay = (iso: string) => {
    const d = new Date(`${iso}T00:00:00`);
    return Number.isNaN(d.getTime())
      ? iso
      : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  };

  /** Compact action cluster: secondary ghost/outline Pay + high-contrast primary Handover/Return, single horizontal row. */
  const renderActions = (b: BookingDto, compact = false) => {
    const isConfirmed = b.status === "CONFIRMED";
    const isOut = b.status === "OUT_ON_RENT";
    const pad = compact ? "px-2.5 min-h-9 text-[11px]" : "px-2.5 min-h-9 text-xs";
    return (
      <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap flex-nowrap" onClick={(e) => e.stopPropagation()}>
        {(isConfirmed || isOut) && b.balanceDue > 0 && (
          <button
            type="button"
            onClick={() => {
              setPaymentModalBooking(b);
              setPaymentModalKind("BALANCE");
            }}
            className={`${pad} rounded-lg btn-payment shadow-xs cursor-pointer whitespace-nowrap shrink-0`}
          >
            {compact ? "Pay" : "Add Payment"}
          </button>
        )}

        {b.status === "COMPLETED" && b.additionalDue > 0 && (
          <button
            type="button"
            onClick={() => {
              setPaymentModalBooking(b);
              setPaymentModalKind("EXTRA");
            }}
            className={`${pad} rounded-lg font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0`}
          >
            Extra Due
          </button>
        )}

        {b.status === "COMPLETED" && b.depositStatus === "HELD" && b.refundAmount > 0 && (
          <button
            type="button"
            onClick={() => {
              setPaymentModalBooking(b);
              setPaymentModalKind("REFUND");
            }}
            className={`${pad} rounded-lg font-semibold bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0`}
          >
            Refund Dep
          </button>
        )}

        {isConfirmed && (
          <button
            type="button"
            onClick={() => {
              setHandoverBooking(b);
              setHandoverPhotoIds([]);
              setHandoverCondition("");
              setHandoverPayMode("CASH");
            }}
            className={`${pad} rounded-lg btn-handover shadow-xs cursor-pointer whitespace-nowrap shrink-0`}
          >
            Handover
          </button>
        )}

        {isOut && (
          <button
            type="button"
            onClick={() => {
              setReturnBooking(b);
              setReturnPhotoIds([]);
              setActualReturnDate(todayIST());
              setDamageCharge(0);
              setCleaningCharge(0);
              setReturnNotes("");
              setNextAction("AVAILABLE");
              setRefundPayMode("CASH");
            }}
            className={`${pad} rounded-lg font-semibold bg-accent hover:bg-accent-hover text-accent-fg shadow-xs cursor-pointer whitespace-nowrap shrink-0`}
          >
            Return
          </button>
        )}

        {!compact && (
          <button
            type="button"
            onClick={() => setSelectedOrder(b)}
            className="px-2 min-h-9 rounded-lg text-xs font-medium text-ink-soft hover:text-ink hover:bg-subtle-hover transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Details
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 md:space-y-5 animate-in fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="eyebrow">COUNTER LEDGER</span>
          <div className="flex items-center gap-2.5 mt-1 flex-wrap">
            <h1 className="page-title text-[24px] md:text-[28px]">Rental Orders</h1>
            <span className="num text-[11px] font-semibold bg-accent-soft text-accent border border-accent-border px-2.5 py-0.5 rounded-full">
              {bookings.length >= 100 && statusFilter !== "CONFIRMED" && statusFilter !== "OUT_ON_RENT"
                ? `Showing ${visibleBookings.length} (latest 100)`
                : plural(visibleBookings.length, "order")}
            </span>
          </div>
        </div>

        <Link
          href="/crm/bookings/new"
          className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2 min-h-10 text-sm rounded-full transition-all shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Counter Booking</span>
        </Link>
      </div>

      {/* Urgency, Search, Group Toggle & Status Tabs */}
      <div className="surface p-3 md:p-3.5 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Urgency filter bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "OVERDUE", label: "Overdue" },
                { id: "NEXT_7_DAYS", label: "Next 7 Days" },
                { id: "THIS_MONTH", label: "This Month" },
              ] as const
            ).map((u) => {
              const active = urgencyFilter === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setUrgencyFilter(u.id)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border cursor-pointer ${
                    active
                      ? "bg-accent text-accent-fg border-accent font-semibold"
                      : "bg-subtle text-ink-soft border-transparent hover:bg-subtle-hover hover:text-ink"
                  }`}
                >
                  {u.label}
                </button>
              );
            })}
          </div>

          {/* Search + Chronological / Customer group toggle */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <input
                type="text"
                placeholder="Search ID, client, phone, SKU..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-9 pr-8 py-2 bg-subtle border border-line rounded-lg text-ink placeholder-mute focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all"
              />
              <Search className="w-3.5 h-3.5 text-mute absolute left-3 top-2.5" />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Clear search"
                  className="absolute right-0 top-0 w-8 h-8 flex items-center justify-center text-mute hover:text-ink"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex rounded-lg p-0.5 bg-subtle border border-line shrink-0">
              {(
                [
                  { id: "CHRONOLOGICAL", label: "Chronological" },
                  { id: "CUSTOMER", label: "Group by Customer" },
                ] as const
              ).map((m) => {
                const active = groupMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setGroupMode(m.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      active ? "bg-surface text-ink shadow-2xs" : "text-ink-soft hover:text-ink"
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Status tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs no-scrollbar pt-2 border-t border-line-soft">
          {[
            { id: "ALL", label: "All Orders" },
            { id: "CONFIRMED", label: "Confirmed" },
            { id: "OUT_ON_RENT", label: "Out on Rent" },
            { id: "COMPLETED", label: "Completed" },
            { id: "CANCELLED", label: "Cancelled" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              aria-pressed={statusFilter === tab.id}
              className={`px-3 py-1 rounded-md text-xs whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-accent-soft text-accent font-semibold"
                  : "text-ink-soft font-medium hover:bg-subtle-hover hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bookings display */}
      {loadError && !loading ? (
        <LoadError message={loadError} onRetry={loadBookings} />
      ) : loading ? (
        <div className="surface p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-accent mx-auto mb-2" />
          <div className="text-xs text-mute">Loading booking records...</div>
        </div>
      ) : visibleBookings.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon={ClipboardList}
            title="No orders found"
            hint="Try clearing the search or urgency/status filters, or start a new counter booking."
            action={
              urgencyFilter !== "ALL" || statusFilter !== "ALL" || searchTerm ? (
                <button
                  type="button"
                  onClick={() => {
                    setUrgencyFilter("ALL");
                    setStatusFilter("ALL");
                    setSearchTerm("");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 min-h-10 border border-line bg-surface hover:bg-subtle-hover text-ink rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Reset filters
                </button>
              ) : (
                <Link href="/crm/bookings/new" className="btn-primary inline-flex items-center gap-1.5 px-4 min-h-10 rounded-lg text-xs font-semibold">
                  <Plus className="w-3.5 h-3.5" />
                  New Counter Booking
                </Link>
              )
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {groupedBookings.map((group) => {
            const isCollapsed = !!collapsedGroups[group.key];
            return (
              <section key={group.key} className="surface overflow-hidden">
                {/* Collapsible sticky bucket header */}
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  className="w-full px-4 py-2.5 bg-subtle border-b border-line flex items-center justify-between gap-3 text-left sticky top-0 z-10 cursor-pointer hover:bg-subtle-hover/60 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-mute shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-mute shrink-0" />
                    )}
                    <span className="text-sm font-semibold text-ink truncate">{group.title}</span>
                    {group.subtitle && (
                      <span className="num text-xs text-mute hidden sm:inline whitespace-nowrap">{group.subtitle}</span>
                    )}
                    <span className="num text-xs text-ink-soft whitespace-nowrap">
                      ({plural(group.items.length, "order")})
                    </span>
                  </div>
                  <div className="num text-xs text-ink-soft shrink-0 whitespace-nowrap">
                    Pending: <span className="font-semibold text-ink">{formatINR(group.pendingBalance)}</span>
                  </div>
                </button>

                {!isCollapsed && (
                  <>
                    {/* Mobile (< 768px): compact stacked cards */}
                    <div className="md:hidden divide-y divide-line-soft">
                      {group.items.map((b) => {
                        const urg = getUrgencyMeta(b);
                        const firstItem = b.items[0];
                        const extraItemsCount = Math.max(0, b.items.length - 1);
                        const due = b.status === "CANCELLED" ? 0 : Math.max(0, b.balanceDue);
                        return (
                          <article
                            key={b.id}
                            onClick={() => setSelectedOrder(b)}
                            className={`p-3.5 space-y-2 cursor-pointer hover:bg-subtle/50 transition-colors ${
                              b.status === "CANCELLED" ? "opacity-55" : urg.isFarFuture ? "opacity-75" : ""
                            }`}
                          >
                            {/* Top row: Customer + relative urgency badge + Due ₹ */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-ink text-sm truncate">{b.customer.name}</span>
                                {urg.label && (
                                  <span
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap ${
                                      urg.isOverdue
                                        ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                        : "bg-subtle text-ink-soft border border-line"
                                    }`}
                                  >
                                    {urg.label}
                                  </span>
                                )}
                              </div>
                              {due > 0 ? (
                                <span className="num text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200/80 [html[data-theme='dark']_&]:bg-amber-950/40 [html[data-theme='dark']_&]:text-amber-300 [html[data-theme='dark']_&]:border-amber-800/50 shrink-0">
                                  Due {formatINR(due)}
                                </span>
                              ) : (
                                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                                  {b.status === "CANCELLED" ? "Closed" : "Settled"}
                                </span>
                              )}
                            </div>

                            {/* Mid row: SKU pill + short title + date range */}
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {firstItem && <CostumePhotoPreview items={b.items} status={b.status} variant="thumb" />}
                                {firstItem && (
                                  <span className="num text-[10px] font-semibold px-1.5 py-0.5 rounded bg-subtle border border-line text-ink whitespace-nowrap">
                                    {firstItem.garmentId}
                                  </span>
                                )}
                                <span className="text-ink-soft truncate">
                                  {firstItem ? firstItem.name : "Costume"}
                                  {extraItemsCount > 0 ? ` +${extraItemsCount}` : ""}
                                </span>
                              </div>
                              <span className="num text-[11px] text-ink-soft whitespace-nowrap shrink-0">
                                {shortDay(b.pickupDate)} → {shortDay(b.returnDueDate)}
                              </span>
                            </div>

                            {/* Bottom row: ID/Dep + compact Pay & Handover buttons */}
                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <span className="num text-[11px] text-mute truncate">
                                {b.id}
                                {b.depositTotal > 0 ? ` · Dep ${compactDep(b.depositTotal)}` : ""}
                              </span>
                              {renderActions(b, true)}
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {/* Tablet & Desktop (>= 768px): 5-column calm ledger table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full min-w-[820px] text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-line text-[11px] font-semibold uppercase tracking-wider text-mute">
                            <th className="py-2.5 px-4">Customer &amp; Order</th>
                            <th className="py-2.5 px-4">Costume</th>
                            <th className="py-2.5 px-4">Pickup → Return</th>
                            <th className="py-2.5 px-4 text-right">Balance Due</th>
                            <th className="py-2.5 px-4 text-right w-[196px] shrink-0">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line-soft">
                          {group.items.map((b) => {
                            const urg = getUrgencyMeta(b);
                            const firstItem = b.items[0];
                            const extraItemsCount = Math.max(0, b.items.length - 1);
                            const due = b.status === "CANCELLED" ? 0 : Math.max(0, b.balanceDue);
                            return (
                              <tr
                                key={b.id}
                                onClick={() => setSelectedOrder(b)}
                                className={`cursor-pointer hover:bg-subtle/60 transition-colors ${
                                  b.status === "CANCELLED" ? "opacity-55" : urg.isFarFuture ? "opacity-75" : ""
                                }`}
                              >
                                {/* 1. Customer & Order (2 lines) */}
                                <td className="py-3 px-4 align-middle">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-ink text-sm truncate max-w-[180px] xl:max-w-[230px]">
                                      {b.customer.name}
                                    </span>
                                    <StatusBadge status={b.status} />
                                  </div>
                                  <div className="num text-[11px] text-mute mt-0.5 flex items-center gap-1.5 whitespace-nowrap">
                                    <span className="font-medium text-ink-soft">{b.id}</span>
                                    {b.eventName && <span className="hidden xl:inline truncate max-w-[160px]">· {b.eventName}</span>}
                                  </div>
                                </td>

                                {/* 2. Costume (2 lines) */}
                                <td className="py-3 px-4 align-middle">
                                  <div className="flex items-center gap-1.5">
                                    {firstItem && <CostumePhotoPreview items={b.items} status={b.status} variant="thumb" />}
                                    {firstItem && (
                                      <span className="num font-semibold text-[11px] bg-subtle text-ink px-1.5 py-0.5 rounded border border-line whitespace-nowrap">
                                        {firstItem.garmentId}
                                      </span>
                                    )}
                                    <span className="font-medium text-ink-soft truncate max-w-[160px] xl:max-w-[230px]">
                                      {firstItem ? firstItem.name : "—"}
                                      {extraItemsCount > 0 ? ` +${extraItemsCount}` : ""}
                                    </span>
                                  </div>
                                  <div className="num text-[11px] text-mute mt-0.5 whitespace-nowrap">
                                    Rent {formatINR(b.rentalTotal)}
                                    {b.depositTotal > 0 && (
                                      <span
                                        title="Refundable security deposit settled after costume return"
                                        className="ml-2 num text-ink-soft"
                                      >
                                        · Dep {compactDep(b.depositTotal)}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {/* 3. Pickup -> Return */}
                                <td className="py-3 px-4 align-middle whitespace-nowrap">
                                  <div className="num text-ink font-medium">
                                    {shortDay(b.pickupDate)} → {shortDay(b.returnDueDate)}
                                  </div>
                                  {urg.label && (
                                    <div className={`text-[11px] font-medium mt-0.5 ${urg.isOverdue ? "text-rose-600 dark:text-rose-400" : "text-mute"}`}>
                                      {urg.label}
                                    </div>
                                  )}
                                </td>

                                {/* 4. Balance Due */}
                                <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                                  {due > 0 ? (
                                    <span className="num inline-block text-xs font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80 [html[data-theme='dark']_&]:bg-amber-950/40 [html[data-theme='dark']_&]:text-amber-300 [html[data-theme='dark']_&]:border-amber-800/50">
                                      Due {formatINR(due)}
                                    </span>
                                  ) : (
                                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                      {b.status === "CANCELLED" ? "Closed" : "Settled"}
                                    </span>
                                  )}
                                </td>

                                {/* 5. Actions */}
                                <td className="py-3 px-4 align-middle text-right whitespace-nowrap w-[196px] shrink-0">
                                  {renderActions(b, false)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* HANDOVER / PICKUP MODAL */}
      {handoverBooking && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[60] animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-md w-full p-5 border border-line shadow-2xl space-y-4 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div>
                <span className="num text-xs text-plum font-bold">
                  {handoverBooking.id}
                </span>
                <h3 className="section-title text-lg">
                  Store Handover to Customer
                </h3>
              </div>
              <button
                onClick={() => setHandoverBooking(null)}
                aria-label="Close" className="w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-mute hover:text-ink hover:bg-ivory-deep"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-stone-50 rounded-xl space-y-1 text-stone-700">
                <div>Client: <strong className="text-stone-900">{handoverBooking.customer.name}</strong></div>
                <div>Pieces: <strong>{handoverBooking.items.map((i) => i.name).join(", ")}</strong></div>
                <div>Return Due Date: <strong className="num text-rose-800">{handoverBooking.returnDueDate}</strong></div>
              </div>

              {/* Balance Collection */}
              <AmountBlock b={handoverBooking} compact />
              <div className="p-3 bg-amber-50/70 border border-amber-200/60 rounded-xl space-y-2">
                <div className="flex items-center justify-between font-bold text-amber-950">
                  <span>Final amount to collect now:</span>
                  <span className="num text-sm">{formatINR(handoverBooking.balanceDue)}</span>
                </div>
                {handoverBooking.balanceDue > 0 && (
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-stone-600 mb-1">
                      Payment Mode Received
                    </label>
                    <select
                      value={handoverPayMode}
                      onChange={(e) => setHandoverPayMode(e.target.value as PayMode)}
                      className="w-full p-2 bg-white border border-amber-300 rounded-lg font-semibold"
                    >
                      <option value="CASH">Cash at Counter</option>
                      <option value="UPI">UPI / GPay / PhonePe</option>
                      <option value="CARD">Card Swiped</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                  Handover Condition Verification
                </label>
                <input
                  type="text"
                  value={handoverCondition}
                  onChange={(e) => setHandoverCondition(e.target.value)}
                  placeholder="e.g. Small stain on left sleeve, zari intact, hanger & bag given"
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium"
                />
              </div>

              {/* Handover Photos */}
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
                <PhotoCapture
                  kind="HANDOVER"
                  bookingId={handoverBooking.id}
                  photoIds={handoverPhotoIds}
                  onChangePhotoIds={setHandoverPhotoIds}
                  label="Handover Photos (Optional)"
                  sublabel="Document any pre-existing marks or accessories before client leaves (auto-compressed <400KB)"
                  disabled={submittingHandover}
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-3 border-t border-stone-100">
              <button
                onClick={() => setHandoverBooking(null)}
                className="flex-1 min-h-11 rounded-xl border border-stone-200 text-stone-700 font-semibold text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteHandover}
                disabled={submittingHandover}
                className="flex-1 min-h-11 btn-action-orange rounded-xl text-xs shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submittingHandover ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Confirm Pickup</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RETURN & SETTLEMENT MODAL */}
      {returnBooking && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[60] animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-lg w-full p-5 border border-line shadow-2xl space-y-4 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div>
                <span className="num text-xs text-plum font-bold">
                  {returnBooking.id}
                </span>
                <h3 className="section-title text-lg">
                  Return Inspection &amp; Deposit Settlement
                </h3>
              </div>
              <button
                onClick={() => setReturnBooking(null)}
                aria-label="Close" className="w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-mute hover:text-ink hover:bg-ivory-deep"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="p-3 bg-stone-50 rounded-xl space-y-1">
                <div>Client: <strong className="text-stone-900">{returnBooking.customer.name}</strong></div>
                <div>Due Date: <span className="num">{returnBooking.returnDueDate}</span></div>
                <div>Security Deposit Held: <strong className="num text-emerald-800">{formatINR(returnBooking.depositTotal)}</strong></div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                    Actual Return Date *
                  </label>
                  <input
                    type="date"
                    value={actualReturnDate}
                    onChange={(e) => setActualReturnDate(e.target.value)}
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl num font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                    Next Garment Action
                  </label>
                  <select
                    value={nextAction}
                    onChange={(e) => setNextAction(e.target.value as NextAction)}
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl font-semibold"
                  >
                    <option value="AVAILABLE">Good Condition (Make Available)</option>
                    <option value="DRY_CLEAN">Send to Dry Clean</option>
                    <option value="REPAIR">Needs Minor Repair / Stitching</option>
                    <option value="DAMAGED">Heavy Damage / Hold</option>
                  </select>
                </div>
              </div>

              {(nextAction === "DRY_CLEAN" || nextAction === "REPAIR") && (
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                    Assigned Care Vendor Name
                  </label>
                  <input
                    type="text"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="Vendor name (dry cleaner / tailor)"
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                    Damage Deduction (₹)
                  </label>
                  <input
                    type="number"
                    value={damageCharge}
                    onChange={(e) => setDamageCharge(Number(e.target.value) || 0)}
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl num"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                    Extra Stain Cleaning (₹)
                  </label>
                  <input
                    type="number"
                    value={cleaningCharge}
                    onChange={(e) => setCleaningCharge(Number(e.target.value) || 0)}
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl num"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                  Inspection Remarks
                </label>
                <input
                  type="text"
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  placeholder="e.g. Returned on time, minor dupatta stain"
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-700 uppercase mb-1">
                  Deposit Refund Payment Mode
                </label>
                <select
                  value={refundPayMode}
                  onChange={(e) => setRefundPayMode(e.target.value as Parameters<typeof setRefundPayMode>[0])}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-semibold"
                >
                  <option value="CASH">Cash Refund at Counter</option>
                  <option value="UPI">UPI Refund to Customer Phone</option>
                  <option value="BANK_TRANSFER">Bank Transfer / IMPS</option>
                </select>
              </div>

              {/* Damage & Defect Photos */}
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
                <PhotoCapture
                  kind="DAMAGE"
                  bookingId={returnBooking.id}
                  photoIds={returnPhotoIds}
                  onChangePhotoIds={setReturnPhotoIds}
                  label="Damage / Defect Evidence Photos (Optional)"
                  sublabel="Photograph stains, tears or missing accessories for settlement record (auto-compressed <400KB)"
                  disabled={submittingReturn}
                />
              </div>

              <div className="p-3 bg-amber-50/60 border border-amber-200/80 rounded-xl text-amber-900 text-[11px] space-y-1">
                <div className="font-bold">Automated Server Settlement Engine:</div>
                <div>• Late fees are calculated at 15% of rental per day by server.</div>
                <div>• Net refund = Security Deposit − (Late fee + Damage + Cleaning).</div>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-3 border-t border-stone-100">
              <button
                onClick={() => setReturnBooking(null)}
                className="flex-1 min-h-11 rounded-xl border border-stone-200 text-stone-700 font-semibold text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteReturn}
                disabled={submittingReturn}
                className="flex-1 min-h-11 bg-plum hover:bg-plum-dark text-white font-bold rounded-xl text-xs shadow-xs flex items-center justify-center gap-1.5"
              >
                {submittingReturn ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Settle Deposit &amp; Complete Return</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP RECEIPT MODAL */}
      {whatsappReceipt && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[60] animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-md w-full p-5 border border-line shadow-2xl space-y-4 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-stone-900 text-sm">WhatsApp Receipt Generated</h3>
              </div>
              <button
                onClick={() => setWhatsappReceipt(null)}
                aria-label="Close" className="w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-mute hover:text-ink hover:bg-ivory-deep"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <pre className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl text-[11px] font-mono text-stone-800 whitespace-pre-wrap max-h-60 overflow-y-auto leading-relaxed">
              {whatsappReceipt}
            </pre>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={copyReceipt}
                className="flex-1 min-h-11 rounded-xl border border-stone-200 text-stone-700 font-semibold text-xs"
              >
                {copiedReceipt ? "Copied" : "Copy Text"}
              </button>
              <button
                onClick={() => setWhatsappReceipt(null)}
                className="flex-1 min-h-11 bg-plum text-white font-semibold rounded-xl text-xs shadow-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ORDER DETAILS MODAL */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[60] animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-lg w-full border border-line shadow-2xl flex flex-col max-h-[calc(100dvh-6rem)] overflow-hidden">
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-line">
              <div>
                <span className="num text-xs text-accent font-bold">
                  {selectedOrder.id}
                </span>
                <h3 className="section-title text-lg">
                  Order Details
                </h3>
              </div>
              <button
                onClick={closeDetails}
                aria-label="Close" className="w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-mute hover:text-ink hover:bg-subtle cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
              <div className="p-3 bg-stone-50 rounded-xl flex flex-col sm:flex-row gap-3">
              <div className="flex-1 min-w-0 space-y-1 break-words">
                <div>Client: <strong className="text-stone-900">{selectedOrder.customer.name}</strong></div>
                <div>Phone: <strong className="num">+91 {selectedOrder.customer.phone}</strong></div>
                <div>Status: <StatusBadge status={selectedOrder.status} className="ml-2" /></div>
                {selectedOrder.eventName && (
                  <div>Event: <strong className="text-stone-900">{selectedOrder.eventName}</strong>
                    {selectedOrder.eventDate && <span className="text-stone-500"> · {formatDate(selectedOrder.eventDate)}</span>}
                  </div>
                )}
                <div>
                  Rental: <strong className="num text-stone-900">{formatDate(selectedOrder.pickupDate)} → {formatDate(selectedOrder.returnDueDate)}</strong>
                  <span className="text-stone-500"> ({daysBetween(selectedOrder.pickupDate, selectedOrder.returnDueDate) + 1} days)</span>
                </div>
                {selectedOrder.notes && <div className="text-stone-600">Notes: {selectedOrder.notes}</div>}
              </div>
              <div className="w-28 sm:w-32 md:w-36 shrink-0 self-start">
                <CostumePhotoPreview items={selectedOrder.items} status={selectedOrder.status} />
              </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-stone-400 uppercase block mb-1">
                  Booked Costumes ({selectedOrder.items.length})
                </span>
                <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl bg-ivory p-2 space-y-1">
                  {selectedOrder.items.map((i, idx) => { const rentalDayCount = edDays(selectedOrder); return (
                    <div key={idx} className="flex items-center justify-between gap-2 py-1 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <CostumePhotoPreview items={selectedOrder.items} index={idx} variant="thumb" status={selectedOrder.status} />
                        <div className="min-w-0">
                          <span className="num font-bold text-plum mr-2">{i.garmentId}</span>
                          <span className="font-semibold">{i.name}</span>
                          {i.rack && <span className="text-stone-400 text-[10px] ml-1">({i.rack})</span>}
                        </div>
                      </div>
                      <span className="num font-bold text-stone-800 text-right">
                        {formatINR(i.rentalPrice)}
                        {i.plan && (
                          <span className="block text-[10px] font-normal text-stone-500">
                            {formatINR(i.plan.baseRent)} for {i.plan.includedDays} day{i.plan.includedDays === 1 ? "" : "s"}
                            {Math.max(0, rentalDayCount - i.plan.includedDays) > 0 && ` + ${Math.max(0, rentalDayCount - i.plan.includedDays)} extra day${rentalDayCount - i.plan.includedDays === 1 ? "" : "s"} × ${formatINR(i.plan.extraPerDay)}`}
                          </span>
                        )}
                      </span>
                    </div>
                  ); })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 p-3 bg-stone-50 rounded-xl">
                <div className="col-span-2 space-y-2">
                  <AmountBlock b={selectedOrder} />
                  <SettlementBlock b={selectedOrder} />
                  {(selectedOrder.status === "CONFIRMED" || selectedOrder.status === "OUT_ON_RENT") && selectedOrder.balanceDue > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentModalBooking(selectedOrder);
                        setPaymentModalKind("BALANCE");
                      }}
                      className="w-full min-h-11 btn-payment rounded-xl text-xs shadow-xs cursor-pointer"
                    >
                      Add Payment
                    </button>
                  )}
                </div>

                {selectedOrder.additionalDue > 0 && (
                  <div className="col-span-2 p-2.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between mt-1">
                    <div>
                      <span className="text-rose-900 font-bold block text-xs">Amount Client Still Owes</span>
                      <span className="num font-bold text-rose-700 text-sm">
                        {formatINR(selectedOrder.additionalDue)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentModalBooking(selectedOrder);
                        setPaymentModalKind("EXTRA");
                      }}
                      className="px-3 min-h-10 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold text-xs shadow-xs cursor-pointer"
                    >
                      Add payment → Extra
                    </button>
                  </div>
                )}

                {selectedOrder.depositStatus === "HELD" && selectedOrder.refundAmount > 0 && (
                  <div className="col-span-2 p-3 bg-amber-50 border border-amber-200 rounded-xl mt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-amber-900 font-bold block text-xs">Deposit Refund Pending</span>
                      <span className="text-[11px] text-amber-800">
                        Refund of <strong className="num text-sm">{formatINR(selectedOrder.refundAmount)}</strong> is held in shop vault awaiting handover to customer.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentModalBooking(selectedOrder);
                        setPaymentModalKind("REFUND");
                      }}
                      className="px-3.5 min-h-10 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-bold text-xs shadow-xs shrink-0 cursor-pointer flex items-center gap-1.5"
                    >
                      <span>Pay deposit refund</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Payment Ledger / History */}
              {selectedOrder.payments && selectedOrder.payments.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold text-stone-400 uppercase block mb-1">
                    Payment Ledger ({selectedOrder.payments.length})
                  </span>
                  <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl bg-white p-2 text-[11px]">
                    {selectedOrder.payments.map((p) => (
                      <div key={p.id} className="flex items-center justify-between py-1 num">
                        <div>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold mr-2 ${
                            p.kind === "EXTRA"
                              ? "bg-rose-100 text-rose-800"
                              : p.kind === "REFUND"
                              ? "bg-purple-100 text-purple-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}>
                            {p.kind}
                          </span>
                          <span className="text-stone-600">{p.mode}</span>
                          {p.note && <span className="text-stone-400 text-[10px] ml-1">({p.note})</span>}
                        </div>
                        <div className="text-right">
                          <span className="num font-bold text-ink">{formatINR(p.amount)}</span>
                          <span className="num text-mute text-[9px] block">{p.paidOn}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Pinned Responsive Footer Action Grid (zero horizontal overflow or clipping) */}
            <div className="shrink-0 px-5 py-3.5 border-t border-line bg-surface space-y-2.5">
              {/* Primary Action Row */}
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={buildWhatsAppLink(
                    selectedOrder.customer.whatsapp || selectedOrder.customer.phone || "",
                    formatWhatsAppReceipt(selectedOrder)
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-10 px-3 inline-flex items-center justify-center gap-1.5 btn-action-orange rounded-xl text-xs shadow-xs"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>WhatsApp Slip</span>
                </a>
                <Link
                  href={`/crm/billing/invoices?bookingId=${selectedOrder.id}`}
                  className="min-h-10 px-3 inline-flex items-center justify-center btn-handover rounded-xl text-xs shadow-xs"
                >
                  Print Invoice
                </Link>
              </div>

              {/* Management & Destructive Actions Row (clean wrap) */}
              {(selectedOrder.status !== "CANCELLED" || isAdmin) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {selectedOrder.status !== "CANCELLED" && (
                    <button
                      onClick={() => openEditDetails(selectedOrder)}
                      className="px-3.5 min-h-10 border border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 [html[data-theme='dark']_&]:border-blue-700/60 [html[data-theme='dark']_&]:bg-blue-950/40 [html[data-theme='dark']_&]:text-blue-300 [html[data-theme='dark']_&]:hover:bg-blue-900/50 font-semibold rounded-lg text-xs cursor-pointer transition-colors"
                    >
                      Edit details
                    </button>
                  )}
                  {isAdmin && (selectedOrder.status === "CONFIRMED" || selectedOrder.status === "OUT_ON_RENT") && (
                    <>
                      <button
                        onClick={() => openReschedule(selectedOrder)}
                        className="px-3.5 min-h-10 border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 [html[data-theme='dark']_&]:border-emerald-700/60 [html[data-theme='dark']_&]:bg-emerald-950/40 [html[data-theme='dark']_&]:text-emerald-300 [html[data-theme='dark']_&]:hover:bg-emerald-900/50 font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>Reschedule</span>
                      </button>
                      {selectedOrder.status === "OUT_ON_RENT" && (
                        <button
                          onClick={() => submitUndoPickup(selectedOrder)}
                          disabled={undoBusy}
                          className="px-3 min-h-10 bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5 shrink-0" />
                          <span>{undoBusy ? "Undoing..." : "Undo Handover"}</span>
                        </button>
                      )}
                      {selectedOrder.status === "CONFIRMED" && (
                        <button
                          onClick={() => openCancel(selectedOrder)}
                          className="px-3 min-h-10 bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5 shrink-0" />
                          <span>Cancel Booking</span>
                        </button>
                      )}
                    </>
                  )}
                  {isAdmin && selectedOrder.status !== "OUT_ON_RENT" && (
                    <button
                      onClick={() => deleteBookingForever(selectedOrder)}
                      className="ml-auto px-3 min-h-10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 border border-rose-300 dark:border-rose-800 font-semibold rounded-lg text-xs cursor-pointer"
                    >
                      Delete permanently
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* CANCEL MODAL (admin) */}
      {cancelOrder && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[70] animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-md w-full p-5 border border-line shadow-2xl space-y-4 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <div>
              <span className="num text-xs text-plum font-bold">{cancelOrder.id}</span>
              <h3 className="section-title text-lg">Cancel booking</h3>
              <p className="text-[11px] text-stone-500 mt-1">
                This frees the outfit dates immediately. Received so far: <strong>{formatINR(cancelOrder.amountPaid)}</strong>.
              </p>
              {amountLines(cancelOrder).depositPaid > 0 && (
                <p className="text-[11px] mt-2 p-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900">
                  Security deposit <strong>{formatINR(amountLines(cancelOrder).depositPaid)}</strong> is the customer&apos;s money. It is returned in full.
                </p>
              )}
              <p className="text-[11px] text-stone-500 mt-2">Rent advance not given back below is kept by the shop.</p>
            </div>
            <input
              type="text"
              value={cnReason}
              onChange={(e) => { setCnReason(e.target.value); setCnError(null); }}
              maxLength={300}
              placeholder="Reason (optional), e.g. customer changed the date"
              className="w-full p-2.5 min-h-11 bg-ivory border border-line rounded-xl text-xs"
            />
            {cancelOrder.amountPaid > 0 && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="block">
                  <span className="block text-[11px] font-bold text-stone-700 uppercase mb-1">Rent advance to give back (₹)</span>
                  <input
                    type="number"
                    min={0}
                    max={cancelOrder.amountPaid - amountLines(cancelOrder).depositPaid}
                    value={cnRefund}
                    onChange={(e) => { setCnRefund(e.target.value); setCnError(null); }}
                    placeholder="0 = keep rent advance"
                    className="w-full p-2.5 min-h-11 bg-ivory border border-line rounded-xl num"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-bold text-stone-700 uppercase mb-1">Money given back by</span>
                  <select
                    value={cnMode}
                    onChange={(e) => { setCnMode(e.target.value as PayMode); setCnError(null); }}
                    className="w-full p-2.5 min-h-11 bg-ivory border border-line rounded-xl"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank transfer</option>
                    <option value="CARD">Card</option>
                  </select>
                </label>
              </div>
            )}
            {cnError && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs">
                {cnError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setCancelOrder(null)}
                className="px-4 min-h-11 rounded-xl border border-stone-200 text-stone-700 font-semibold text-xs"
              >
                Keep booking
              </button>
              <button
                onClick={submitCancel}
                disabled={cnBusy}
                className="px-4 min-h-11 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white font-semibold text-xs"
              >
                {cnBusy ? "Cancelling…" : "Cancel booking"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESCHEDULE MODAL (admin) */}
      {editOrder && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[70]">
          <div className="modal-solid bg-surface rounded-2xl max-w-md w-full p-5 border border-line shadow-2xl space-y-3 text-xs max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <h3 className="font-display font-semibold text-ink text-base">Edit booking details</h3>
            <p className="text-[11px] text-ink-soft">{editOrder.id} · to change pickup / return dates use Reschedule.</p>
            <label className="block font-bold text-ink-soft uppercase text-[11px]">Event name
              <input value={edName} onChange={(e) => setEdName(e.target.value)} maxLength={150} className="mt-1 w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-ink normal-case" />
            </label>
            <label className="block font-bold text-ink-soft uppercase text-[11px]">Event date
              <input type="date" value={edDate} onChange={(e) => setEdDate(e.target.value)} className="mt-1 w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-ink" />
            </label>
            <label className="block font-bold text-ink-soft uppercase text-[11px]">Notes
              <textarea value={edNotes} onChange={(e) => setEdNotes(e.target.value)} rows={2} maxLength={1000} className="mt-1 w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-ink normal-case" />
            </label>
            {isAdmin && editOrder.status !== "COMPLETED" && (
              <div className="space-y-2 pt-1">
                <div className="font-bold text-ink-soft uppercase text-[11px]">Booked for {edDays(editOrder)} day{edDays(editOrder) === 1 ? "" : "s"}</div>
                <div className="rent-card rounded-xl p-2.5 flex items-start gap-3">
                  <button
                    type="button" role="switch" aria-checked={edExtraOn} aria-label="Charge extra for extra days" onClick={() => setEdExtraOn((v) => !v)}
                    className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer ${edExtraOn ? "bg-plum" : "bg-stone-400"}`}
                  >
                    <span className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${edExtraOn ? "translate-x-5" : ""}`} />
                  </button>
                  <div>
                    <div className="font-bold text-ink">Charge extra for extra days {edExtraOn ? "(ON)" : "(OFF)"}</div>
                    <div className="text-ink-soft mt-0.5">{edExtraOn ? "Set how many days the rent covers and the charge for each extra day." : "OFF: the rent stays the same for all booked days."}</div>
                  </div>
                </div>
                {editOrder.items.map((i) => {
                  const e = edRent[i.garmentId];
                  if (!e) return null;
                  const t = edTotal(editOrder, i.garmentId);
                  const box = "rent-field w-full min-h-11 p-2 rounded-xl font-mono font-bold text-right";
                  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 8);
                  const set = (patch: Partial<EdPlan>) => setEdRent((r) => ({ ...r, [i.garmentId]: { ...r[i.garmentId], ...patch } }));
                  const extraDays = edExtraOn && isNum(e.days) ? Math.max(0, edDays(editOrder) - Number(e.days)) : 0;
                  return (
                    <div key={i.garmentId} className="rent-card rounded-xl p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 truncate font-medium text-ink">{i.garmentId} · {i.name}</div>
                        <div className="font-mono font-bold text-ink shrink-0">{Number.isFinite(t) ? formatINR(t) : "—"}</div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block text-[10px] font-bold uppercase text-ink-soft">Rent (₹)
                          <input type="text" inputMode="numeric" placeholder="0" value={e.rent} onChange={(ev) => set({ rent: digits(ev.target.value) })} className={box} aria-label={`Rent for ${i.garmentId}`} />
                        </label>
                        <label className="block text-[10px] font-bold uppercase text-ink-soft">Deposit (₹)
                          <input type="text" inputMode="numeric" placeholder="0" value={e.dep} onChange={(ev) => set({ dep: digits(ev.target.value) })} className={box} aria-label={`Security deposit for ${i.garmentId}`} />
                        </label>
                      </div>
                      {edExtraOn && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block text-[10px] font-bold uppercase text-ink-soft">Rent covers first (days)
                            <input type="text" inputMode="numeric" placeholder="0" value={e.days} onChange={(ev) => set({ days: digits(ev.target.value).slice(0, 2) })} className={box} aria-label={`Days the rent of ${i.garmentId} covers`} />
                          </label>
                          <label className="block text-[10px] font-bold uppercase text-ink-soft">Each extra day (₹)
                            <input type="text" inputMode="numeric" placeholder="0" value={e.extra} onChange={(ev) => set({ extra: digits(ev.target.value) })} className={box} aria-label={`Extra day charge for ${i.garmentId}`} />
                          </label>
                        </div>
                      )}
                      <div className="text-[11px] text-ink-soft">
                        {edExtraOn
                          ? `${extraDays} extra day${extraDays === 1 ? "" : "s"} × ${formatINR(Number(e.extra) || 0)} = ${formatINR(extraDays * (Number(e.extra) || 0))}. `
                          : `Rent for all ${edDays(editOrder)} day${edDays(editOrder) === 1 ? "" : "s"}. `}
                        Now {formatINR(i.rentalPrice)}. Deposit now {formatINR(i.securityDeposit)} (refundable).
                      </div>
                    </div>
                  );
                })}
                <div className="text-[11px] text-ink-soft">Use this for a discount, a correction or a different deposit. The bill and balance update, and every change is saved in the audit log. The deposit cannot go below what was already received as deposit.</div>
              </div>
            )}
            {edError && <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700">{edError}</div>}
            <div className="flex gap-2 pt-1">
              <button onClick={() => setEditOrder(null)} className="flex-1 min-h-11 rounded-xl border border-line font-semibold text-ink-soft cursor-pointer">Cancel</button>
              <button onClick={submitEditDetails} disabled={edSaving} className="flex-1 min-h-11 rounded-xl bg-plum text-white font-semibold disabled:opacity-60 cursor-pointer">{edSaving ? "Saving..." : "Save"}</button>
            </div>
          </div>
        </div>
      )}

      {rescheduleOrder && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[70] animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-md w-full p-5 border border-line shadow-2xl space-y-4 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <div>
              <span className="num text-xs text-plum font-bold">{rescheduleOrder.id}</span>
              <h3 className="section-title text-lg">Reschedule booking</h3>
              <p className="text-[11px] text-stone-500 mt-1">
                Every costume is re-checked against other bookings (1-day buffer). Currently {formatDate(rescheduleOrder.pickupDate)} to{" "}
                {formatDate(rescheduleOrder.returnDueDate)}.
              </p>
              <p className="text-[11px] text-stone-500 mt-1">
                If the number of days changes, the rent of each costume is worked out again from its saved plan (rent, days covered, extra day charge). An older booking without a plan keeps a hand-set rent; use Edit details to change it.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="block text-[11px] font-bold text-stone-700 uppercase mb-1">Pickup</span>
                <input
                  type="date"
                  value={rsPickup}
                  min={todayIST()}
                  disabled={rescheduleOrder.status === "OUT_ON_RENT"}
                  onChange={(e) => setRsPickup(e.target.value)}
                  className="w-full p-2.5 min-h-11 bg-ivory border border-line rounded-xl disabled:opacity-60"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-bold text-stone-700 uppercase mb-1">Return due</span>
                <input
                  type="date"
                  value={rsReturn}
                  min={rsPickup}
                  onChange={(e) => setRsReturn(e.target.value)}
                  className="w-full p-2.5 min-h-11 bg-ivory border border-line rounded-xl"
                />
              </label>
            </div>
            {rescheduleOrder.status === "OUT_ON_RENT" && (
              <p className="text-[11px] text-stone-500">Already out on rent: only the return date can change.</p>
            )}
            <input
              type="text"
              value={rsReason}
              onChange={(e) => setRsReason(e.target.value)}
              maxLength={300}
              placeholder="Reason, e.g. event date moved / customer asked for 2 more days"
              className="w-full p-2.5 min-h-11 bg-ivory border border-line rounded-xl text-xs"
            />
            {rsError && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs">
                {rsError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRescheduleOrder(null)}
                className="px-4 min-h-11 rounded-xl border border-stone-200 text-stone-700 font-semibold text-xs"
              >
                Cancel
              </button>
              <button
                onClick={submitReschedule}
                disabled={rsSaving}
                className="px-4 min-h-11 rounded-xl bg-plum hover:bg-plum-dark text-white font-bold text-xs flex items-center gap-2"
              >
                {rsSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save new dates</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Add Payment Modal */}
      {paymentModalBooking && (
        <AddPaymentModal
          isOpen={Boolean(paymentModalBooking)}
          onClose={() => setPaymentModalBooking(null)}
          onSuccess={(updated) => {
            loadBookings();
            if (selectedOrder?.id === updated.id) {
              setSelectedOrder(updated);
            }
          }}
          booking={paymentModalBooking}
          initialKind={paymentModalKind}
          initialAmount={
            paymentModalKind === "REFUND"
              ? paymentModalBooking.refundAmount
              : paymentModalKind === "EXTRA"
              ? paymentModalBooking.additionalDue
              : paymentModalBooking.balanceDue
          }
        />
      )}
    </div>
  );
}

export default function BookingsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-mute">Loading bookings...</div>}>
      <BookingsContent />
    </Suspense>
  );
}
