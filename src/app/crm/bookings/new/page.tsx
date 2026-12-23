"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  UserCheck,
  Shirt,
  Wallet,
  CheckCircle2,
  AlertTriangle,
  Plus,
  ShieldCheck,
  Trash2,
  Search,
  Loader2,
  MapPin,
  Clock,
  Sparkles,
  MessageCircle,
  Copy,
  Check,
  ArrowRight,
  Filter,
} from "lucide-react";
import { bookingsApi, customersApi, garmentsApi } from "@/lib/api";
import { formatINR, formatDate, errMsg } from "@/lib/utils";
import { todayIST, addDaysISO } from "@/lib/dates";
import { buildWhatsAppLink, getGarmentEmoji, noRefundPolicyWhatsAppLines } from "@/lib/whatsappReceipt";
import { CostumeThumb } from "@/components/ui/CostumeThumb";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { CustomerDto, GarmentDto, QuoteResponse, PayMode, ConflictInfo, RentPlanInput } from "@/types/api";
import { PRODUCT_CATEGORIES } from "@/types";

function NewBookingWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Wizard Step:
  // 1 = Costumes (Visual Selection & Wardrobe Inspection)
  // 2 = Customer (Client Information)
  // 3 = Dates & Schedule (Event, Pickup, Return with automated conflict check)
  // 4 = Financial Quote (Tariff, Deposit, Advance, Mode, Remarks)
  // 5 = Confirmation (Turso DB Booking created & WhatsApp Receipt)
  const [step, setStep] = useState<number>(1);

  // Data
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [garments, setGarments] = useState<GarmentDto[]>([]);
  const garmentCache = useRef<Map<string, GarmentDto>>(new Map());
  const [loadingGarments, setLoadingGarments] = useState(false);
  const [garmentsError, setGarmentsError] = useState<string | null>(null);
  const [garmentsReload, setGarmentsReload] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [garmentSearch, setGarmentSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [customerSearch, setCustomerSearch] = useState("");

  // Customer State (Step 2)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerWhatsapp, setCustomerWhatsapp] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [customerCity, setCustomerCity] = useState("Bargarh");

  // Dates & Event State (Step 3) - Default: Pickup tomorrow, event in 2 days, return in 4 days
  const [eventName, setEventName] = useState("Wedding Reception");
  const [eventDate, setEventDate] = useState("");
  const [pickupDate, setPickupDate] = useState("");
  const [returnDueDate, setReturnDueDate] = useState("");
  const [today, setToday] = useState("");

  useEffect(() => {
    const todayStr = todayIST();
    const tomorrow = addDaysISO(todayIST(), 1);
    const inTwoDays = addDaysISO(todayIST(), 2);
    const inFourDays = addDaysISO(todayIST(), 4);
    setToday(todayStr);
    setPickupDate(tomorrow);
    setEventDate(inTwoDays);
    setReturnDueDate(inFourDays);
  }, []);

  // Garments & Line Items (Step 1)
  const [selectedGarmentIds, setSelectedGarmentIds] = useState<string[]>([]);
  const selectedRef = useRef<string[]>([]);
  useEffect(() => {
    selectedRef.current = selectedGarmentIds;
  });

  // Charges & Payments (Step 4)
  const [dryCleanCharge, setDryCleanCharge] = useState<number>(0);
  const [transitCharge, setTransitCharge] = useState<number>(0);
  const [advanceAmount, setAdvanceAmount] = useState<number>(2000);
  const advanceEdited = useRef(false); // true once staff types their own advance
  const [depositReceived, setDepositReceived] = useState<number>(0); // security deposit handed over now
  // security deposit per costume for this booking (staff can correct it); empty = the deposit set in Inventory
  const [depositEdits, setDepositEdits] = useState<Record<string, string>>({});
  const [paymentMode, setPaymentMode] = useState<PayMode>("UPI");
  const [bookingNotes, setBookingNotes] = useState("");

  // Server Quote & Conflicts
  // rent plan per costume typed in the quote (staff or owner): rent, days covered, extra-day charge (in rupees or % of rent)
  type PlanEdit = { rent?: string; days?: string; extra?: string; unit?: "rs" | "pct" };
  const [planEdits, setPlanEdits] = useState<Record<string, PlanEdit>>({});
  const setPlan = (id: string, patch: PlanEdit) => setPlanEdits((p) => ({ ...p, [id]: { ...p[id], ...patch } }));
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [conflicts, setConflicts] = useState<ConflictInfo[]>([]);

  // Submission State (Step 5)
  const [submitting, setSubmitting] = useState(false);
  const [createdBookingId, setCreatedBookingId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);

  // Pre-fill from query params if available
  useEffect(() => {
    const qSku = searchParams.get("sku");
    const qCustId = searchParams.get("customerId");
    const qName = searchParams.get("name");
    const qPhone = searchParams.get("phone");

    if (qSku) {
      const skuUpper = qSku.toUpperCase();
      setSelectedGarmentIds((prev) => (prev.includes(skuUpper) ? prev : [skuUpper, ...prev]));
      // Fetch garment directly to ensure photo, rack and metadata are immediately cached
      garmentsApi
        .getById(skuUpper)
        .then((g: GarmentDto) => {
          garmentCache.current.set(g.id, g);
          setGarments((prev) => {
            if (prev.some((x) => x.id === g.id)) return prev;
            return [g, ...prev];
          });
        })
        .catch(() => {
          // unknown SKU: don't leave an invisible piece in the selection
          setSelectedGarmentIds((prev) => prev.filter((id) => id !== skuUpper));
        });
    }

    if (qCustId) setSelectedCustomerId(qCustId);
    if (qName) setCustomerName(qName);
    if (qPhone) {
      setCustomerPhone(qPhone);
      setCustomerWhatsapp(qPhone);
    }
  }, [searchParams]);

  // Load existing customers directory
  useEffect(() => {
    customersApi
      .list()
      .then((res) => {
        const items = res.items || [];
        setCustomers(items);
        const qCustId = searchParams.get("customerId");
        const hit = qCustId ? items.find((c) => c.id === qCustId) : undefined;
        if (hit) {
          setCustomerName(hit.name);
          setCustomerPhone(hit.phone);
          setCustomerWhatsapp(hit.whatsapp || hit.phone);
          setCustomerAddress(hit.address || "");
          setCustomerCity(hit.city || "Bargarh");
        }
      })
      .catch(() => setCustomers([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch available garments for current dates
  useEffect(() => {
    if (!pickupDate || !returnDueDate || returnDueDate < pickupDate) return;
    let alive = true;
    setLoadingGarments(true);
    setGarmentsError(null);
    garmentsApi
      .listAll({ availableFrom: pickupDate, availableTo: returnDueDate })
      .then((res) => {
        if (!alive) return;
        const items = res.items || [];
        items.forEach((g) => garmentCache.current.set(g.id, g));
        setGarments((prev) => {
          // Preserve any pre-selected garments that were directly fetched
          const map = new Map<string, GarmentDto>();
          items.forEach((g) => map.set(g.id, g));
          // keep only pieces already chosen (e.g. from ?sku=); drop others no longer free for the new dates
          prev.forEach((g) => {
            if (!map.has(g.id) && selectedRef.current.includes(g.id)) map.set(g.id, g);
          });
          return Array.from(map.values());
        });
      })
      .catch((e) => {
        if (!alive) return;
        setGarments([]);
        setGarmentsError(e instanceof Error && e.message ? e.message : "Could not load outfits.");
      })
      .finally(() => alive && setLoadingGarments(false));
    return () => {
      alive = false;
    };
  }, [pickupDate, returnDueDate, garmentsReload]);

  // Handle selecting an existing customer
  const handleSelectCustomer = (c: CustomerDto) => {
    setSelectedCustomerId(c.id);
    setCustomerName(c.name);
    setCustomerPhone(c.phone);
    setCustomerWhatsapp(c.whatsapp || c.phone);
    setCustomerAddress(c.address || "");
    setCustomerCity(c.city || "Bargarh");
  };

  // Toggle Garment Selection
  const toggleGarment = (id: string) => {
    if (selectedGarmentIds.includes(id)) {
      setSelectedGarmentIds(selectedGarmentIds.filter((gId) => gId !== id));
    } else {
      setSelectedGarmentIds([...selectedGarmentIds, id]);
    }
  };

  // Fetch Server Quote whenever garments, dates or charges change
  const quoteSeq = useRef(0);
  // only valid edits for costumes still in the cart are sent (the server validates again and rejects the rest)
  const rentPlans = useMemo(() => {
    const out: Record<string, RentPlanInput> = {};
    for (const id of selectedGarmentIds) {
      const e = planEdits[id];
      if (!e) continue;
      const plan: RentPlanInput = {};
      const rent = Number(e.rent);
      if (e.rent !== undefined && e.rent.trim() !== "" && Number.isInteger(rent) && rent >= 0) plan.baseRent = rent;
      const days = Number(e.days);
      if (e.days !== undefined && e.days.trim() !== "" && Number.isInteger(days) && days >= 1 && days <= 30) plan.includedDays = days;
      const extra = Number(e.extra);
      if (e.extra !== undefined && e.extra.trim() !== "" && Number.isFinite(extra) && extra >= 0) {
        if (e.unit === "pct") {
          if (Number.isInteger(extra) && extra <= 100) plan.extraPercent = extra;
        } else if (Number.isInteger(extra)) plan.extraPerDay = extra;
      }
      if (Object.keys(plan).length) out[id] = plan;
    }
    return out;
  }, [planEdits, selectedGarmentIds]);
  const deposits = useMemo(() => {
    const out: Record<string, number> = {};
    for (const id of selectedGarmentIds) {
      const raw = depositEdits[id];
      const n = Number(raw);
      if (raw !== undefined && raw.trim() !== "" && Number.isInteger(n) && n >= 0) out[id] = n;
    }
    return out;
  }, [depositEdits, selectedGarmentIds]);
  const fetchQuote = useCallback(async () => {
    const seq = ++quoteSeq.current; // only the newest request may update state
    if (selectedGarmentIds.length === 0 || !pickupDate || !returnDueDate || returnDueDate < pickupDate) {
      setQuote(null);
      setConflicts([]);
      setQuoteError(null);
      return;
    }

    setQuoting(true);
    try {
      const q = await bookingsApi.quote({
        garmentIds: selectedGarmentIds,
        pickupDate,
        returnDueDate,
        dryCleanCharge: Math.max(0, Math.round(Number(dryCleanCharge) || 0)),
        transitCharge: Math.max(0, Math.round(Number(transitCharge) || 0)),
        advance: Math.max(0, Math.round(Number(advanceAmount) || 0)),
        depositReceived: Math.max(0, Math.round(Number(depositReceived) || 0)),
        ...(Object.keys(rentPlans).length ? { rentPlans } : {}),
        ...(Object.keys(deposits).length ? { deposits } : {}),
      });
      if (seq !== quoteSeq.current) return;
      setQuote(q);
      setConflicts(q.conflicts || []);
      setQuoteError(null);
      // the pre-filled advance must never exceed the bill (cheap pieces): trim it unless staff typed their own
      if (!advanceEdited.current && q.grandTotal > 0 && Number(advanceAmount) > q.grandTotal) setAdvanceAmount(q.grandTotal);
    } catch (err) {
      if (seq !== quoteSeq.current) return;
      setQuote(null);
      setQuoteError(errMsg(err, "Could not calculate the quote."));
    } finally {
      if (seq === quoteSeq.current) setQuoting(false);
    }
  }, [selectedGarmentIds, pickupDate, returnDueDate, dryCleanCharge, transitCharge, advanceAmount, depositReceived, rentPlans, deposits]);

  useEffect(() => {
    fetchQuote();
  }, [fetchQuote]);

  // "Checking availability" is only a momentary notice: remove it as soon as the check finishes
  useEffect(() => {
    if (!quoting) setStepError((e) => (e === "Checking availability, wait a moment." ? null : e));
  }, [quoting]);

  // Per-step validation
  // Step 1 = Costumes, Step 2 = Customer, Step 3 = Dates, Step 4 = Quote
  const validateStep = (s: number): string | null => {
    if (s >= 1) {
      if (selectedGarmentIds.length === 0) return "Please select at least one costume or jewellery piece.";
    }
    if (s >= 2) {
      if (!customerName.trim()) return "Customer name is required.";
      if (!/^\d{10}$/.test(customerPhone.trim())) return "Phone must be a 10-digit mobile number.";
      if (customerWhatsapp.trim() && !/^\d{10}$/.test(customerWhatsapp.trim())) {
        return "WhatsApp must be a 10-digit number (or leave it empty).";
      }
    }
    if (s >= 3) {
      if (quoting) return "Checking availability, wait a moment.";
      if (!eventDate || !pickupDate || !returnDueDate) return "Event, pickup and return dates are required.";
      if (today && pickupDate < today) return "Pickup date cannot be in the past.";
      if (returnDueDate < pickupDate) return "Return date cannot be before pickup date.";
      if ((Date.parse(returnDueDate) - Date.parse(pickupDate)) / 86400000 + 1 > 30) {
        return "A rental cannot be longer than 30 days.";
      }
      if (conflicts.length > 0) {
        return "A selected costume is already reserved for these dates. Remove it or adjust your rental dates.";
      }
    }
    if (s >= 4) {
      if (conflicts.length > 0) {
        return "A selected costume is already reserved for these dates. Remove it or change the dates.";
      }
      if (quoteError) return quoteError;
      if (!quote) return "Wait for the quote to load.";
      const adv = Math.round(Number(advanceAmount) || 0);
      if (adv < 0) return "Advance cannot be negative.";
      const dep = Math.round(Number(depositReceived) || 0);
      if (dep < 0) return "Security deposit received cannot be negative.";
      if (dep > quote.depositTotal) return `Security deposit received cannot be more than the deposit (${formatINR(quote.depositTotal)}).`;
      if (adv + dep > quote.grandTotal) {
        return `Advance + deposit cannot be more than the total (${formatINR(quote.grandTotal)}).`;
      }
    }
    return null;
  };

  const goToStep = (target: number) => {
    if (target > step) {
      const err = validateStep(target - 1);
      if (err) {
        setStepError(err);
        return;
      }
    }
    setStepError(null);
    setStep(target);
  };

  // Submit Booking to Database
  const handleSubmitBooking = async () => {
    const err = validateStep(4);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError(null);

    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await bookingsApi.create({
        customer: {
          id: selectedCustomerId || undefined,
          name: customerName.trim(),
          phone: customerPhone.trim(),
          whatsapp: customerWhatsapp.trim() || customerPhone.trim(),
          address: customerAddress.trim() || undefined,
          city: customerCity.trim() || "Bargarh",
        },
        eventName: eventName.trim() || "Rental Booking",
        eventDate,
        pickupDate,
        returnDueDate,
        garmentIds: selectedGarmentIds,
        dryCleanCharge: Math.max(0, Math.round(Number(dryCleanCharge) || 0)),
        transitCharge: Math.max(0, Math.round(Number(transitCharge) || 0)),
        advance: {
          amount: Math.max(0, Math.round(Number(advanceAmount) || 0)),
          mode: paymentMode,
        },
        notes: bookingNotes.trim() || undefined,
        ...(Object.keys(rentPlans).length ? { rentPlans } : {}),
        ...(Object.keys(deposits).length ? { deposits } : {}),
        ...(Math.round(Number(depositReceived) || 0) > 0 ? { depositReceived: Math.round(Number(depositReceived)) } : {}),
      });

      setCreatedBookingId(res.id);
      setStep(5);
    } catch (err) {
      setSubmitError(errMsg(err, "Failed to create booking."));
    } finally {
      setSubmitting(false);
    }
  };

  // garmentCache is only written in loaders/effects (never during render), so reading it here is safe: it keeps picked costumes visible when the list filter changes.
  const selectedCostumes = selectedGarmentIds
    // eslint-disable-next-line react-hooks/refs
    .map((id) => garmentCache.current.get(id) || garments.find((g) => g.id === id))
    .filter((g): g is GarmentDto => !!g);

  // listed rent (before extra-day charges); the final amount comes from the server quote
  const totalBaseRent = selectedCostumes.reduce((s, g) => s + (g.rentalPrice || 0), 0);
  const totalBaseDeposit = selectedCostumes.reduce((s, g) => s + (g.securityDeposit || 0), 0);

  // Dynamic categories list from loaded wardrobe — exact DB values, boutique order (unknown ones last)
  const uniqueCategories = [
    "ALL",
    ...Array.from(new Set(garments.map((g) => g.category))).sort((a, b) => {
      const ia = (PRODUCT_CATEGORIES as readonly string[]).indexOf(a);
      const ib = (PRODUCT_CATEGORIES as readonly string[]).indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    }),
  ];

  const filteredGarments = garments.filter((g) => {
    const q = garmentSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      g.name.toLowerCase().includes(q) ||
      g.id.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q) ||
      (g.colour && g.colour.toLowerCase().includes(q)) ||
      (g.fabric && g.fabric.toLowerCase().includes(q)) ||
      g.rack.toLowerCase().includes(q);
    const matchesCategory =
      selectedCategory === "ALL" || g.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="max-w-4xl mx-auto space-y-5 px-1 sm:px-2 pb-16">
      {/* Top Header */}
      <div className="flex items-center justify-between bg-white p-3.5 sm:p-4 rounded-2xl border border-line shadow-2xs">
        <div className="flex items-center gap-3">
          <Link
            href="/crm/bookings"
            className="p-2 rounded-xl border border-line hover:bg-ivory text-ink-soft hover:text-ink transition-colors min-h-11 min-w-11 flex items-center justify-center"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="eyebrow text-plum">BOOKING WIZARD</span>
            </div>
            <h1 className="page-title text-lg sm:text-xl">
              Outfit Rental Booking
            </h1>
          </div>
        </div>

        {step < 5 && (
          <div className="text-xs font-semibold text-plum bg-plum/10 border border-plum/20 px-3 py-1.5 rounded-full font-mono shrink-0">
            Step {step} of 4
          </div>
        )}
      </div>

      {/* Wizard Progress Steps Indicator: 1. Costumes -> 2. Customer -> 3. Dates -> 4. Quote */}
      {step < 5 && (
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5 text-center text-xs">
          {[
            { s: 1, title: "1. Costumes", icon: Shirt },
            { s: 2, title: "2. Customer", icon: UserCheck },
            { s: 3, title: "3. Dates", icon: Calendar },
            { s: 4, title: "4. Quote", icon: Wallet },
          ].map((item) => {
            const Icon = item.icon;
            const isDone = step > item.s;
            const isCurrent = step === item.s;
            return (
              <button
                key={item.s}
                onClick={() => goToStep(item.s)}
                className={`p-2.5 sm:p-3 min-h-11 rounded-xl border flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${
                  isCurrent
                    ? "bg-plum text-white border-plum font-bold shadow-xs"
                    : isDone
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold"
                    : "bg-white text-ink-soft border-line hover:border-plum/30"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{item.title}</span>
                <span className="sm:hidden font-mono text-[11px] font-bold">Step {item.s}</span>
              </button>
            );
          })}
        </div>
      )}

      {stepError && step < 5 && (
        <div
          role="alert"
          ref={(el) => el?.scrollIntoView({ block: "center", behavior: "smooth" })}
          className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2.5 animate-in fade-in"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-medium">{stepError}</span>
        </div>
      )}

      {/* Conflicts Alert Banner (shown on Dates & Quote steps if schedule overlap is detected) */}
      {conflicts.length > 0 && (step === 3 || step === 4) && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 space-y-2 animate-in fade-in">
          <div className="flex items-center gap-2 font-bold text-sm text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Schedule Conflict Detected (Double-Booking Prevented)</span>
          </div>
          <div className="space-y-1">
            {conflicts.map((c, i) => (
              <div key={i} className="pl-6 text-[11px] flex items-center justify-between">
                <div>
                  • <strong className="font-mono">{c.garmentId}</strong> ({c.garmentName || "Costume"}) is already reserved by booking{" "}
                  <strong className="font-mono">{c.heldBy}</strong> for{" "}
                  <span className="font-semibold">{c.from} to {c.to}</span>.
                </div>
                <button
                  type="button"
                  onClick={() => toggleGarment(c.garmentId)}
                  className="text-[10px] text-rose-700 underline font-semibold hover:text-rose-900 cursor-pointer ml-2 shrink-0"
                >
                  Remove Piece
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          STEP 1: COSTUMES & WARDROBE SELECTION
          - Visual Product Cards with Photo/Preview, SKU, Rack, Rent & Deposit
          - Category Filter Chips + Quick Search
          - Sticky / Bottom Selection Summary Bar
          ========================================================================= */}
      {step === 1 && (
        <div className="bg-white rounded-2xl border border-line p-4 sm:p-6 shadow-2xs space-y-5">
          <div className="border-b border-line-soft pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <span className="eyebrow text-plum">STEP 1 OF 4</span>
              <h2 className="font-display font-bold text-ink text-base sm:text-lg">
                Choose Outfits
              </h2>
              <p className="text-xs text-mute mt-0.5">
                Browse bridal &amp; sider lehengas, gowns, gents blazers/tuxedos/jodhpuri, couple pairs, haldi-mehendi outfits and jewellery.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="num font-bold text-xs bg-plum/10 text-plum border border-plum/20 px-3 py-1 rounded-full">
                {selectedGarmentIds.length} Selected
              </span>
            </div>
          </div>

          {/* Search Bar & Category Filter Pills */}
          <div className="space-y-2.5">
            <div className="relative">
              <input
                type="text"
                value={garmentSearch}
                onChange={(e) => setGarmentSearch(e.target.value)}
                placeholder="Search by SKU (e.g. LF-001), name, colour, or rack location..."
                className="w-full pl-9 pr-4 min-h-11 py-2.5 bg-ivory border border-line rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
              />
              <Search className="w-4 h-4 text-mute absolute left-3 top-3" />
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
              {uniqueCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 min-h-11 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? "bg-plum text-white shadow-2xs"
                      : "bg-ivory hover:bg-stone-100 text-ink-soft border border-line"
                  }`}
                >
                  {cat === "ALL" ? "All Pieces" : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-mute pt-1">
            <span>
              Showing {filteredGarments.length} outfits available for rental window{" "}
              <span className="font-mono font-semibold text-ink">{pickupDate}</span> to{" "}
              <span className="font-mono font-semibold text-ink">{returnDueDate}</span>.
            </span>
            {loadingGarments && (
              <span className="text-plum font-semibold flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Checking...</span>
              </span>
            )}
          </div>

          {/* Visual Garment Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-3.5 max-h-[520px] overflow-y-auto pr-1">
            {filteredGarments.map((g) => {
              const isSelected = selectedGarmentIds.includes(g.id);
              return (
                <article
                  key={g.id}
                  onClick={() => toggleGarment(g.id)}
                  className={`group relative overflow-hidden rounded-2xl border transition-all cursor-pointer flex flex-col ${
                    isSelected
                      ? "bg-plum/5 border-plum ring-2 ring-plum shadow-xs"
                      : "bg-white border-line hover:border-plum/40 hover:shadow-2xs"
                  }`}
                >
                  {/* Card Media (aspect-[16/10] compact catalogue ratio) */}
                  <div className="aspect-[16/10] relative overflow-hidden bg-ivory-deep">
                    <CostumeThumb
                      src={g.mainPhotoUrl}
                      alt={g.name}
                      code={g.id}
                      className="absolute inset-0"
                      imgClassName="group-hover:scale-105 transition-transform duration-500"
                    />

                    {/* Top-Left: SKU Badge */}
                    <div className="absolute top-2 left-2 z-10">
                      <span className="num font-bold text-[10px] bg-black/75 text-white px-2 py-0.5 rounded-md backdrop-blur-xs shadow-xs">
                        {g.id}
                      </span>
                    </div>

                    {/* Top-Right: Selection Indicator Checkbox */}
                    <div className="absolute top-2 right-2 z-10">
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all ${
                          isSelected
                            ? "bg-plum text-white shadow-xs"
                            : "bg-white/90 border border-line text-transparent"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    </div>

                    {/* Bottom-Right: Availability Status Badge */}
                    <div className="absolute bottom-2 right-2 z-10">
                      <StatusBadge status={g.status} className="text-[10px] py-0.5 px-2 shadow-xs backdrop-blur-xs" />
                    </div>

                    {/* Bottom-Left: Size Tag */}
                    <div className="absolute bottom-2 left-2 z-10">
                      <span className="num text-[10px] font-bold bg-white/95 text-plum border border-plum/30 px-2 py-0.5 rounded-full shadow-2xs backdrop-blur-xs">
                        Size {g.size}
                      </span>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="eyebrow-mute text-[9px] uppercase tracking-wider truncate">
                          {g.category}
                        </span>
                        <div className="flex items-center gap-1 text-[10.5px] text-ink-soft shrink-0">
                          <MapPin className="w-3 h-3 text-plum shrink-0" />
                          <span className="num font-semibold">{g.rack}{g.shelf ? ` · ${g.shelf}` : ""}</span>
                        </div>
                      </div>
                      <h3
                        className="font-display font-semibold text-xs sm:text-[13px] text-ink line-clamp-2 mt-0.5 leading-snug"
                        title={g.name}
                      >
                        {g.name}
                      </h3>
                      {g.colour && (
                        <span className="text-[10.5px] text-mute truncate block mt-0.5">
                          {g.colour}{g.fabric ? ` · ${g.fabric}` : ""}
                        </span>
                      )}
                    </div>

                    {/* Pricing Row */}
                    <div className="pt-2 border-t border-line-soft flex items-baseline justify-between">
                      <div>
                        <span className="eyebrow-mute text-[8px] block">Rent</span>
                        <span className="num font-display font-bold text-sm sm:text-base text-plum leading-none">
                          {formatINR(g.rentalPrice)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="eyebrow-mute text-[8px] block">Deposit</span>
                        <span className="num text-[11px] font-semibold text-ink-soft leading-none">
                          {formatINR(g.securityDeposit)}
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {!loadingGarments && garmentsError && (
            <div role="alert" className="p-4 mb-3 rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 text-xs flex items-center justify-between gap-3">
              <span>{garmentsError} The list below may be incomplete.</span>
              <button type="button" onClick={() => setGarmentsReload((n) => n + 1)} className="min-h-11 px-4 rounded-xl bg-rose-600 text-white font-bold cursor-pointer">Try again</button>
            </div>
          )}

          {!loadingGarments && !garmentsError && filteredGarments.length === 0 && (
            <div className="p-8 text-center text-xs text-mute border border-dashed border-line rounded-2xl bg-ivory">
              No costume found matching your search. Try adjusting the search term or category filter.
            </div>
          )}

          {/* Selection Bottom Summary Bar & Action */}
          <div className="pt-3 border-t border-line-soft flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-plum/5 p-3.5 sm:p-4 rounded-xl border border-plum/15">
            <div>
              <div className="font-semibold text-xs sm:text-sm text-ink">
                {selectedGarmentIds.length === 0
                  ? "No outfit selected yet"
                  : selectedGarmentIds.length === 1
                  ? "1 Outfit Selected"
                  : `${selectedGarmentIds.length} Outfits Selected`}
              </div>
              <div className="text-[11px] text-mute mt-0.5">
                Base Rent: <strong className="font-mono text-plum">{formatINR(totalBaseRent)}</strong> · Deposit:{" "}
                <strong className="font-mono text-ink-soft">{formatINR(totalBaseDeposit)}</strong>
              </div>
            </div>

            <button
              onClick={() => goToStep(2)}
              disabled={selectedGarmentIds.length === 0}
              className="px-6 py-2.5 bg-plum hover:bg-plum-dark disabled:opacity-40 text-white font-semibold rounded-xl text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer min-h-11 shrink-0"
            >
              <span>Next: Client Information</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          STEP 2: CUSTOMER DETAILS
          - Quick Search Existing Clients
          - Contact & Address Form
          ========================================================================= */}
      {step === 2 && (
        <div className="bg-white rounded-2xl border border-line p-4 sm:p-6 shadow-2xs space-y-5">
          <div className="border-b border-line-soft pb-3">
            <span className="eyebrow text-plum">STEP 2 OF 4</span>
            <h2 className="font-display font-bold text-ink text-base sm:text-lg">
              Client Information
            </h2>
            <p className="text-xs text-mute mt-0.5">
              Select an existing client or register a new customer profile.
            </p>
          </div>

          {/* Quick Search Existing Customers */}
          <div className="space-y-2">
            <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider">
              Quick Search Existing Customers
            </label>
            <div className="relative">
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search client by name or 10-digit mobile number..."
                className="w-full pl-9 pr-4 py-2 bg-ivory border border-line rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
              />
              <Search className="w-4 h-4 text-mute absolute left-3 top-2.5" />
            </div>

            {customerSearch && (
              <div className="max-h-44 overflow-y-auto divide-y divide-line-soft border border-line rounded-xl bg-white shadow-lg">
                {customers
                  .filter(
                    (c) =>
                      c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
                      c.phone.includes(customerSearch)
                  )
                  .map((c) => (
                    <div
                      key={c.id}
                      onClick={() => {
                        handleSelectCustomer(c);
                        setCustomerSearch("");
                      }}
                      className="p-2.5 hover:bg-ivory cursor-pointer flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-ink">{c.name}</span>
                        <span className="text-[11px] text-mute ml-2 font-mono">+91 {c.phone}</span>
                        {c.city && <span className="text-[10px] text-mute ml-2">({c.city})</span>}
                      </div>
                      <span className="text-[10px] bg-plum/10 text-plum font-semibold px-2 py-0.5 rounded">
                        Select
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Customer Input Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 text-xs pt-1">
            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Smt. Sunita Sahu"
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Phone Number (10 digits) *
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 10);
                  // WhatsApp mirrors the phone until the user types a different number there
                  if (!customerWhatsapp || customerWhatsapp === customerPhone) setCustomerWhatsapp(v);
                  setCustomerPhone(v);
                  setSelectedCustomerId("");
                }}
                inputMode="numeric"
                placeholder="9876543210"
                maxLength={10}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono font-bold text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                WhatsApp Number
              </label>
              <input
                type="tel"
                value={customerWhatsapp}
                onChange={(e) => setCustomerWhatsapp(e.target.value.replace(/\D/g, "").slice(0, 10))}
                inputMode="numeric"
                placeholder="9876543210"
                maxLength={10}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Town / City
              </label>
              <input
                type="text"
                value={customerCity}
                onChange={(e) => setCustomerCity(e.target.value)}
                placeholder="Bargarh"
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Local Address / Landmark
              </label>
              <input
                type="text"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                placeholder="e.g. Near Bhatli Chowk, Ward 4"
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
              />
            </div>
          </div>

          <div className="flex justify-between pt-3 border-t border-line-soft">
            <button
              onClick={() => goToStep(1)}
              className="px-5 py-2.5 rounded-xl border border-line hover:bg-ivory text-ink-soft text-xs font-semibold min-h-11 cursor-pointer"
            >
              &larr; Back to Costumes
            </button>
            <button
              onClick={() => goToStep(3)}
              className="px-6 py-2.5 bg-plum hover:bg-plum-dark text-white font-semibold rounded-xl text-xs shadow-xs min-h-11 cursor-pointer"
            >
              Next: Event &amp; Dates &rarr;
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          STEP 3: EVENT & RENTAL SCHEDULE
          - Event Name, Event Date
          - Store Pickup Date, Return Due Date
          - Automated Conflict Check & Real-time Overlap Warnings
          ========================================================================= */}
      {step === 3 && (
        <div className="bg-white rounded-2xl border border-line p-4 sm:p-6 shadow-2xs space-y-5">
          <div className="border-b border-line-soft pb-3">
            <span className="eyebrow text-plum">STEP 3 OF 4</span>
            <h2 className="font-display font-bold text-ink text-base sm:text-lg">
              Event &amp; Rental Schedule
            </h2>
            <p className="text-xs text-mute mt-0.5">
              Set pickup date, event occasion, and return deadline. Conflict check runs automatically.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Event / Occasion Name
              </label>
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="e.g. Sangeet & Reception, Bridal Photoshoot"
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Event Date *
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono font-medium text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Store Pickup Date *
              </label>
              <input
                type="date"
                value={pickupDate}
                min={today}
                onChange={(e) => {
                  const v = e.target.value;
                  setPickupDate(v);
                  if (v && returnDueDate && returnDueDate < v) setReturnDueDate(v);
                }}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono font-semibold text-plum focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Return Due Date *
              </label>
              <input
                type="date"
                value={returnDueDate}
                min={pickupDate}
                onChange={(e) => setReturnDueDate(e.target.value)}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono font-semibold text-rose-800 focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
                required
              />
            </div>
          </div>

          {/* Quick Schedule Preview Summary */}
          <div className="p-3 bg-ivory border border-line rounded-xl text-xs space-y-1">
            <div className="flex items-center gap-2 text-ink-soft font-medium">
              <Clock className="w-3.5 h-3.5 text-plum shrink-0" />
              <span>
                Rental duration:{" "}
                <strong className="font-mono text-ink">
                  {pickupDate && returnDueDate && returnDueDate >= pickupDate
                    ? Math.round((Date.parse(returnDueDate) - Date.parse(pickupDate)) / 86400000) + 1
                    : 0}{" "}
                  days
                </strong>{" "}
                ({formatDate(pickupDate)} &rarr; {formatDate(returnDueDate)})
              </span>
            </div>
          </div>

          <div className="flex justify-between pt-3 border-t border-line-soft">
            <button
              onClick={() => goToStep(2)}
              className="px-5 py-2.5 rounded-xl border border-line hover:bg-ivory text-ink-soft text-xs font-semibold min-h-11 cursor-pointer"
            >
              &larr; Back to Customer
            </button>
            <button
              onClick={() => goToStep(4)}
              disabled={conflicts.length > 0}
              className="px-6 py-2.5 bg-plum hover:bg-plum-dark disabled:opacity-40 text-white font-semibold rounded-xl text-xs shadow-xs min-h-11 cursor-pointer"
            >
              Next: Financial Quote &rarr;
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          STEP 4: FINANCIAL QUOTE & SETTLEMENT
          - Visual Product Review Cards for Selected Outfits
          - Charges (Dry Clean, Transit, Advance) + Payment Mode & Notes
          - Server-side Quote Breakdown
          - Submit Booking Button
          ========================================================================= */}
      {step === 4 && (
        <div className="bg-white rounded-2xl border border-line p-4 sm:p-6 shadow-2xs space-y-5">
          <div className="border-b border-line-soft pb-3">
            <span className="eyebrow text-plum">STEP 4 OF 4</span>
            <h2 className="font-display font-bold text-ink text-base sm:text-lg">
              Real-time Tariff &amp; Deposit Quote
            </h2>
            <p className="text-xs text-mute mt-0.5">
              Review selected items, add extra services, and confirm advance payment.
            </p>
          </div>

          {/* Visual Selected Items Cards */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-ink-soft uppercase tracking-wider">
                Selected Outfits ({selectedCostumes.length})
              </span>
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="text-[11px] text-plum hover:underline font-semibold cursor-pointer"
              >
                + Edit Selection
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {selectedCostumes.map((g) => (
                <div
                  key={g.id}
                  className="p-2.5 sm:p-3 bg-white rounded-xl border border-line flex items-center justify-between gap-3 shadow-2xs"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-line bg-ivory">
                      <CostumeThumb
                        src={g.mainPhotoUrl}
                        alt={g.name}
                        code={g.id}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="num font-bold text-[11px] bg-plum/10 text-plum border border-plum/20 px-2 py-0.5 rounded-md">
                          {g.id}
                        </span>
                        <span className="text-[10px] text-mute uppercase font-semibold">
                          {g.category} · Size {g.size}
                        </span>
                      </div>
                      <div className="font-display font-semibold text-xs text-ink truncate mt-0.5">
                        {g.name}
                      </div>
                      <div className="flex items-center gap-1 text-[10.5px] text-ink-soft">
                        <MapPin className="w-3 h-3 text-plum shrink-0" />
                        <span className="num font-medium">{g.rack}{g.shelf ? ` · ${g.shelf}` : ""}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="num font-display font-bold text-xs sm:text-sm text-plum">
                      {formatINR(g.rentalPrice)}
                    </div>
                    <div className="num text-[10px] text-mute">
                      Dep: {formatINR(g.securityDeposit)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Optional Charges & Advance Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Dry Clean Charge (₹)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={dryCleanCharge}
                onChange={(e) => setDryCleanCharge(Number(e.target.value) || 0)}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Transit / Delivery (₹)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={transitCharge}
                onChange={(e) => setTransitCharge(Number(e.target.value) || 0)}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Rent advance received now (₹) *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={advanceAmount}
                onChange={(e) => { advanceEdited.current = true; setAdvanceAmount(Number(e.target.value) || 0); }}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono font-bold text-plum focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Security deposit received now (₹)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={depositReceived}
                  onChange={(e) => setDepositReceived(Number(e.target.value) || 0)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono font-bold text-plum focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
                  aria-label="Security deposit received now"
                />
                {quote && quote.depositTotal > 0 && (
                  <button
                    type="button"
                    onClick={() => setDepositReceived(quote.depositTotal)}
                    className="shrink-0 min-h-11 px-3 rounded-xl border border-line font-semibold text-plum hover:bg-ivory cursor-pointer"
                  >
                    Full deposit
                  </button>
                )}
              </div>
              <div className="text-[10px] text-ink-soft mt-1">Refundable. Given back when the costume is returned.</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Payment mode (for the money received now)
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PayMode)}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
              >
                <option value="UPI">UPI / GPay / PhonePe</option>
                <option value="CASH">Cash at Counter</option>
                <option value="CARD">Debit / Credit Card</option>
                <option value="BANK_TRANSFER">Bank Transfer / IMPS</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">
                Booking Remarks / Fitting Notes
              </label>
              <input
                type="text"
                value={bookingNotes}
                onChange={(e) => setBookingNotes(e.target.value)}
                placeholder="e.g. Alter blouse waist by 1 inch"
                className="w-full p-2.5 bg-ivory border border-line rounded-xl text-xs text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
              />
            </div>
          </div>

          {/* Quote Breakdown Card */}
          {quoting && !quote ? (
            <div className="p-4 bg-ivory border border-line rounded-xl text-center text-xs text-mute flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-plum" />
              <span>Fetching server-side quote...</span>
            </div>
          ) : quoteError ? (
            <div role="alert" className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{quoteError}</span>
            </div>
          ) : quote ? (
            // stays mounted while a new quote is fetched, so a box keeps its cursor and the characters being typed
            <div aria-busy={quoting} className={`p-4 bg-ivory border border-line rounded-xl space-y-2 text-xs transition-opacity ${quoting ? "opacity-70" : ""}`}>
              <div className="space-y-2 py-1.5 border-y border-line/70">
                <div className="text-[11px] font-bold uppercase text-ink-soft">Booked for {quote.days} day{quote.days === 1 ? "" : "s"} ({pickupDate} to {returnDueDate})</div>
                {quote.items.map((it) => {
                  const e = planEdits[it.garmentId] ?? {};
                  const unit = e.unit ?? "rs";
                  const changed = Object.keys(rentPlans[it.garmentId] ?? {}).length > 0 || deposits[it.garmentId] !== undefined;
                  const box = "rent-field w-full min-h-11 p-2 rounded-xl font-mono font-bold text-right";
                  const lbl = "block text-[10px] font-bold uppercase text-ink-soft";
                  return (
                    <div key={it.garmentId} className="rent-card rounded-xl p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 font-medium text-ink truncate">{it.garmentId} · {it.name}</div>
                        <div className="font-mono font-bold text-ink shrink-0">{formatINR(it.total)}</div>
                      </div>
                      <div className="grid grid-cols-3 items-end gap-2">
                        <label className={lbl}>Rent (₹)
                          <input type="number" min={0} inputMode="numeric" value={e.rent ?? String(it.baseRent)} onChange={(ev) => setPlan(it.garmentId, { rent: ev.target.value })} className={box} aria-label={`Rent for ${it.garmentId}`} />
                        </label>
                        <label className={lbl}>Rent covers (days)
                          <input type="number" min={1} max={30} inputMode="numeric" value={e.days ?? String(it.includedDays)} onChange={(ev) => setPlan(it.garmentId, { days: ev.target.value })} className={box} aria-label={`Number of days the rent of ${it.garmentId} is for`} />
                        </label>
                        <label className={lbl}>Each extra day ({unit === "pct" ? "%" : "₹"})
                          <div className="relative">
                            <input type="number" min={0} inputMode="decimal" value={e.extra ?? (unit === "pct" ? String(quote.extraDayPercent) : String(it.extraPerDay))} onChange={(ev) => setPlan(it.garmentId, { extra: ev.target.value })} className={`${box} pr-14`} aria-label={`Extra day charge for ${it.garmentId}`} />
                            <select
                              value={unit}
                              onChange={(ev) => setPlan(it.garmentId, { unit: ev.target.value as "rs" | "pct", extra: undefined })}
                              className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-12 rounded-lg border border-line bg-transparent px-1 text-xs font-bold text-plum cursor-pointer"
                              aria-label="Extra day charge unit"
                            >
                              <option value="rs">₹</option>
                              <option value="pct">%</option>
                            </select>
                          </div>
                        </label>
                      </div>
                      <div className="grid grid-cols-2 items-end gap-2">
                        <label className={lbl}>Security deposit (₹, refundable)
                          <input
                            type="number" min={0} inputMode="numeric"
                            value={depositEdits[it.garmentId] ?? String(it.deposit)}
                            onChange={(ev) => setDepositEdits((d) => ({ ...d, [it.garmentId]: ev.target.value }))}
                            className={box}
                            aria-label={`Security deposit for ${it.garmentId}`}
                          />
                        </label>
                        <div className="pb-2.5 text-[11px] text-ink-soft">
                          {it.deposit !== it.listedDeposit
                            ? `Inventory deposit is ${formatINR(it.listedDeposit)}. Changed for this booking.`
                            : "Same as in Inventory. Given back after the costume is returned."}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-ink-soft">
                        <span>
                          {formatINR(it.baseRent)} is the rent for the first {it.includedDays} day{it.includedDays === 1 ? "" : "s"}.
                          {it.extraDays > 0
                            ? ` Then ${formatINR(it.extraPerDay)} for each extra day: ${it.extraDays} extra day${it.extraDays === 1 ? "" : "s"} × ${formatINR(it.extraPerDay)} = ${formatINR(it.extraDays * it.extraPerDay)}.`
                            : ` This booking is ${quote.days} day${quote.days === 1 ? "" : "s"}, so there is no extra day charge.`}
                        </span>
                          {changed && (
                            <button type="button" onClick={() => { setPlanEdits((r) => { const n = { ...r }; delete n[it.garmentId]; return n; }); setDepositEdits((r) => { const n = { ...r }; delete n[it.garmentId]; return n; }); }} className="min-h-11 px-2 font-semibold text-plum hover:underline cursor-pointer shrink-0">
                              Reset
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
                <div className="text-[11px] text-ink-soft">Standard rent would be {formatINR(quote.standardRentTotal)}. Change any box for this booking only (discount, special price, long rental).</div>
              </div>
              {(() => {
                const rentSum = quote.items.reduce((t, i) => t + i.baseRent, 0);
                const extraSum = quote.items.reduce((t, i) => t + i.extraDays * i.extraPerDay, 0);
                const covered = Array.from(new Set(quote.items.map((i) => Math.min(i.includedDays, quote.days))));
                const extraCounts = Array.from(new Set(quote.items.filter((i) => i.extraDays > 0).map((i) => i.extraDays)));
                const rentLabel = covered.length === 1 ? `Rent (${covered[0]} day${covered[0] === 1 ? "" : "s"})` : "Rent";
                const extraLabel = extraCounts.length === 1 ? `Extra charge (${extraCounts[0]} extra day${extraCounts[0] === 1 ? "" : "s"})` : "Extra charge (extra days)";
                const row = "flex justify-between text-ink-soft";
                const val = "font-mono font-semibold text-ink";
                return (
                  <>
                    <div className={row}><span>{rentLabel}:</span><span className={val}>{formatINR(rentSum)}</span></div>
                    {extraSum > 0 && <div className={row}><span>{extraLabel}:</span><span className={val}>{formatINR(extraSum)}</span></div>}
                    {quote.dryCleanCharge > 0 && <div className={row}><span>Dry Clean Charge:</span><span className={val}>{formatINR(quote.dryCleanCharge)}</span></div>}
                    {quote.transitCharge > 0 && <div className={row}><span>Transit / Delivery:</span><span className={val}>{formatINR(quote.transitCharge)}</span></div>}
                    <div>
                      <div className={row}><span>Security Deposit <b className="text-plum">(refundable)</b>:</span><span className={val}>{formatINR(quote.depositTotal)}</span></div>
                      <div className="text-[10px] text-mute">Refundable. Given back after the costume is returned.</div>
                    </div>
                  </>
                );
              })()}
              <div className="pt-2 border-t border-line flex justify-between font-bold text-sm text-ink">
                <span>Total:</span>
                <span className="font-mono text-plum">{formatINR(quote.grandTotal)}</span>
              </div>
              <div className="flex justify-between text-emerald-800 [html[data-theme='dark']_&]:text-[#8FC0A3] font-semibold pt-1">
                <span>Rent advance received:</span>
                <span className="font-mono">− {formatINR(quote.advance)}</span>
              </div>
              {quote.depositReceived > 0 && (
                <div className="flex justify-between text-emerald-800 [html[data-theme='dark']_&]:text-[#8FC0A3] font-semibold">
                  <span>Security deposit received:</span>
                  <span className="font-mono">− {formatINR(quote.depositReceived)}</span>
                </div>
              )}
              <div className="due-banner p-2.5 rounded-lg flex items-center justify-between font-bold mt-2">
                <span>Final amount to collect:</span>
                <span className="font-mono text-sm">{formatINR(quote.balanceDue)}</span>
              </div>
            </div>
          ) : null}

          {submitError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex justify-between pt-3 border-t border-line-soft">
            <button
              onClick={() => goToStep(3)}
              className="px-5 py-2.5 rounded-xl border border-line hover:bg-ivory text-ink-soft text-xs font-semibold min-h-11 cursor-pointer"
            >
              &larr; Back to Dates
            </button>
            <button
              onClick={handleSubmitBooking}
              disabled={submitting || quoting || !quote || conflicts.length > 0}
              className="px-6 py-2.5 bg-plum hover:bg-plum-dark disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-xs flex items-center gap-2 min-h-11 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-gold-light" />
                  <span>Locking in Turso DB...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm &amp; Create Booking</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          STEP 5: SUCCESS CONFIRMATION & WHATSAPP RECEIPT
          ========================================================================= */}
      {step === 5 && createdBookingId && (
        <div className="bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-xl text-center space-y-6 animate-in zoom-in-95">
          <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <span className="text-xs font-mono font-bold text-plum uppercase tracking-wider">
              Booking Created Successfully
            </span>
            <h2 className="font-display font-bold text-2xl text-ink">
              {createdBookingId}
            </h2>
            <p className="text-xs text-mute max-w-md mx-auto">
              Garments locked in database for dates {formatDate(pickupDate)} to {formatDate(returnDueDate)}. Received now:{" "}
              <strong className="text-ink">{formatINR((Number(advanceAmount) || 0) + (Number(depositReceived) || 0))}</strong> (rent advance {formatINR(advanceAmount)}{Number(depositReceived) > 0 ? `, security deposit ${formatINR(depositReceived)}` : ""}) recorded in payment ledger.
            </p>
          </div>

          {/* Quick WhatsApp Share & Copy Buttons */}
          {(() => {
            const slipText =
              `👑 *BARNALI FASHION*\n` +
              `_Bridal, Pre-Wedding, Gents & Maternity Rentals_ 🌺\n` +
              `━━━━━━━━━━━━━━━━━━━━\n\n` +
              `🧾 *BOOKING CONFIRMATION SLIP*\n` +
              `🏷️ *Receipt No:* \`#${createdBookingId}\`\n` +
              `━━━━━━━━━━━━━━━━━━━━\n\n` +
              `👤 *CUSTOMER DETAILS*\n` +
              `• *Client Name:* ${customerName}\n` +
              (customerPhone ? `• *Phone:* ${customerPhone}\n\n` : `\n`) +
              `📅 *RENTAL SCHEDULE*\n` +
              `• 📦 *Pickup Date:* ${pickupDate}\n` +
              `• ⏳ *Return Due Date:* *${returnDueDate}*\n\n` +
              `👑 *RESERVED WEDDING JODE & ATTIRES*\n` +
              selectedCostumes
                .map(
                  (g, idx) =>
                    `*${idx + 1}. ${getGarmentEmoji(g.name, g.category)} ${g.name}* (\`${g.id}\`)`
                )
                .join("\n") +
              `\n────────────────────\n\n` +
              `💰 *PAYMENT SUMMARY*\n` +
              `• Total (rent + refundable deposit): ₹${quote?.grandTotal || 0}\n` +
              `• ✅ *Rent Advance Received:* ₹${advanceAmount} (${paymentMode})\n` +
              (Number(depositReceived) > 0 ? `• 🛡️ *Security Deposit Received (refundable):* ₹${depositReceived}\n` : ``) +
              `• ⚠️ *Final Amount to Collect:* *₹${quote?.balanceDue || 0}*\n` +
              `━━━━━━━━━━━━━━━━━━━━\n\n` +
              noRefundPolicyWhatsAppLines().join("\n") + `\n\n` +
              `🛡️ *STUDIO POLICY HIGHLIGHTS*\n` +
              `• Please do not wash or iron delicate bridal embroidery at home.\n\n` +
              `📍 *Studio Address:* LIC Office Road, Bargarh, Odisha\n` +
              `📞 *Helpline:* +91 79782 56488\n\n` +
              `_Thank you for choosing Barnali Fashion! We look forward to making your special day memorable._ ✨💖`;

            return (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <a
                  href={buildWhatsAppLink(customerWhatsapp || customerPhone, slipText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Send WhatsApp Slip</span>
                </a>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(slipText);
                      setCopiedSlip(true);
                      setTimeout(() => setCopiedSlip(false), 2500);
                    } catch {
                      setCopiedSlip(false);
                    }
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-ivory border border-line text-ink font-bold rounded-xl text-xs shadow-xs transition-colors cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-plum" />
                  <span>{copiedSlip ? "Copied to Clipboard! ✓" : "Copy Slip (for Desktop)"}</span>
                </button>
              </div>
            );
          })()}

          <div className="flex items-center justify-center gap-3 pt-4 border-t border-line-soft">
            <Link
              href={`/crm/billing/invoices?bookingId=${createdBookingId}`}
              className="px-4 py-2.5 rounded-xl border border-line hover:bg-ivory text-ink-soft hover:text-ink font-semibold text-xs"
            >
              Print Receipt / Invoice
            </Link>
            <Link
              href="/crm/bookings"
              className="px-5 py-2.5 bg-plum hover:bg-plum-dark text-white font-semibold rounded-xl text-xs shadow-xs"
            >
              Go to Orders List
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NewBookingWizardPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-mute">Loading booking wizard...</div>}>
      <NewBookingWizardContent />
    </Suspense>
  );
}
