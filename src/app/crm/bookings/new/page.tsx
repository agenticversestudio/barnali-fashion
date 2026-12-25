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
  Save,
  X,
} from "lucide-react";
import { bookingsApi, customersApi, draftsApi, garmentsApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatINR, formatDate, errMsg } from "@/lib/utils";
import { todayIST, addDaysISO } from "@/lib/dates";
import { buildWhatsAppLink, getGarmentEmoji, noRefundPolicyWhatsAppLines } from "@/lib/whatsappReceipt";
import { CostumeThumb } from "@/components/ui/CostumeThumb";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { CustomerDto, GarmentDto, QuoteResponse, PayMode, ConflictInfo } from "@/types/api";
import { calcBilling, depositPayload, planPayload, START_RULES, whole, type BillingInput, type PlanEdit } from "@/lib/billing";
import type { RentRules } from "@/server/pricing";
import { PRODUCT_CATEGORIES } from "@/types";

function parseSkuAndRack(rawId: string, rawRack?: string, rawShelf?: string) {
  const sku = rawId.split(/[·|\n]/)[0].trim().replace(/\s*₹.*$/, "").trim();
  const rackClean = (rawRack || "").split(/[·|\n]/)[0].trim();
  const shelfClean = (rawShelf || "").split(/[·|\n]/)[0].trim();
  const rackLabel = [rackClean, shelfClean].filter(Boolean).join(" · ");
  return { sku: sku || rawId, rackLabel };
}

function NewBookingWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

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
  const [stepErrorRaw, setStepError] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [garmentSearch, setGarmentSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [priceBracket, setPriceBracket] = useState<"ALL" | "UNDER_2K" | "2K_5K" | "5K_PLUS">("ALL");
  const [availableOnly, setAvailableOnly] = useState<boolean>(false);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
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
  const [receivedOn, setReceivedOn] = useState(""); // memo only: the day the customer handed the money over

  useEffect(() => {
    const todayStr = todayIST();
    const tomorrow = addDaysISO(todayIST(), 1);
    const inTwoDays = addDaysISO(todayIST(), 2);
    const inFourDays = addDaysISO(todayIST(), 4);
    setToday(todayStr);
    setReceivedOn(todayStr);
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
  // money boxes are text so an empty box stays empty (no stuck "0"); digits only
  const [advanceStr, setAdvanceStr] = useState("");
  const [depositStr, setDepositStr] = useState(""); // security deposit handed over now
  const [extraOn, setExtraOn] = useState(false); // extra-day charge is off until the owner/staff switches it on
  const [rules, setRules] = useState<RentRules>(START_RULES); // the shop's starting values, learned from the server
  const advanceAmount = whole(advanceStr) ?? 0;
  const depositReceived = whole(depositStr) ?? 0;
  // security deposit per costume for this booking (staff can correct it); empty = the deposit set in Inventory
  const [depositEdits, setDepositEdits] = useState<Record<string, string>>({});
  const [paymentMode, setPaymentMode] = useState<PayMode>("UPI");
  const [bookingNotes, setBookingNotes] = useState("");

  // Server Quote & Conflicts
  // rent plan per costume typed in the quote (staff or owner): rent, days covered, extra-day charge (in rupees or % of rent)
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

  // picked costumes (garmentCache is only written in loaders/effects, never during render, so reading it here is safe)
  const selectedCostumes = selectedGarmentIds
    // eslint-disable-next-line react-hooks/refs
    .map((id) => garmentCache.current.get(id) || garments.find((g) => g.id === id))
    .filter((g): g is GarmentDto => !!g);

  // Billing is worked out right here on every key press. The server is only asked about availability and to double-check the totals.
  const billInput: BillingInput = {
    costumes: selectedCostumes.map((g) => ({ id: g.id, name: g.name, rentalPrice: g.rentalPrice, securityDeposit: g.securityDeposit })),
    pickup: pickupDate, returnDue: returnDueDate, extraOn, rules, planEdits, depositEdits, advance: advanceAmount, depositReceived,
  };
  const bill = calcBilling(billInput);

  // what the server is asked (the same numbers the screen shows). Money received is not sent: typing it never needs the network.
  const quoteReq = useMemo(() => {
    if (selectedGarmentIds.length === 0 || !pickupDate || !returnDueDate || returnDueDate < pickupDate) return null;
    const costumes = selectedCostumes.map((g) => ({ id: g.id, name: g.name, rentalPrice: g.rentalPrice, securityDeposit: g.securityDeposit }));
    const inp: BillingInput = { costumes, pickup: pickupDate, returnDue: returnDueDate, extraOn, rules, planEdits, depositEdits, advance: 0, depositReceived: 0 };
    const req = { garmentIds: selectedGarmentIds, pickupDate, returnDueDate, rentPlans: planPayload(inp), deposits: depositPayload(inp) };
    return { req, key: JSON.stringify(req) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGarmentIds, pickupDate, returnDueDate, extraOn, rules, planEdits, depositEdits, garments]);
  const [quotedKey, setQuotedKey] = useState("");
  const quoteSeq = useRef(0);
  const reqRef = useRef(quoteReq);
  useEffect(() => {
    reqRef.current = quoteReq;
  });
  const quoteKey = quoteReq?.key ?? "";
  useEffect(() => {
    const seq = ++quoteSeq.current; // only the newest request may update state
    const cur = reqRef.current;
    if (!cur) {
      setQuote(null);
      setConflicts([]);
      setQuoteError(null);
      setQuotedKey("");
      return;
    }
    const t = setTimeout(async () => {
      setQuoting(true);
      try {
        const q = await bookingsApi.quote(cur.req);
        if (seq !== quoteSeq.current) return;
        setQuote(q);
        setConflicts(q.conflicts || []);
        setQuoteError(null);
        setQuotedKey(cur.key);
        setRules((r) => (r.includedDays === q.includedDays && r.extraDayPercent === q.extraDayPercent ? r : { includedDays: q.includedDays, extraDayPercent: q.extraDayPercent }));
      } catch (err) {
        if (seq !== quoteSeq.current) return;
        setQuote(null);
        setQuoteError(errMsg(err, "Could not check the dates and amounts."));
        setQuotedKey(cur.key);
      } finally {
        if (seq === quoteSeq.current) setQuoting(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [quoteKey]);
  // true once the server has answered for exactly what is on the screen now
  const quoteFresh = !quoteReq || quotedKey === quoteReq.key;
  // the server's totals must be the same as the screen's; if they ever differ the booking is blocked rather than saved with a surprise
  const inSync = !!quote && quoteFresh && !quoting && quote.rentalTotal === bill.rentalTotal && quote.depositTotal === bill.depositTotal && quote.grandTotal === bill.grandTotal;

  // ---- Drafts -------------------------------------------------------------------------------------------------
  // 1) What is typed is kept in this browser for this user (nothing goes to the server while typing), so a refresh or Back loses nothing.
  // 2) "Save as draft" puts an unfinished booking in the Drafts list (a small separate table, not a booking) so the owner can look at it, fix the rates and save it.
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftBanner, setDraftBanner] = useState<{ text: string } | null>(null);
  const [draftMsg, setDraftMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [draftBusy, setDraftBusy] = useState(false);
  const [wipReady, setWipReady] = useState(false);
  const stopSaving = useRef(false);
  const wipKey = user ? `bf_wip_v1_${user.id}` : "";
  const draftParam = searchParams.get("draft");
  const snapshot = {
    v: 1, step: Math.min(step, 4), selectedGarmentIds, selectedCustomerId, customerName, customerPhone, customerWhatsapp, customerAddress, customerCity,
    eventName, eventDate, pickupDate, returnDueDate, extraOn, planEdits, depositEdits, advanceStr, depositStr, receivedOn, paymentMode, bookingNotes,
  };
  const snapKey = JSON.stringify(snapshot);
  const hasContent = selectedGarmentIds.length > 0 || customerName.trim() !== "" || customerPhone.trim() !== "";

  const applyDraft = useCallback((d: Record<string, unknown>) => {
    const str = (k: string) => (typeof d[k] === "string" ? (d[k] as string) : undefined);
    const rec = <T,>(k: string) => (d[k] && typeof d[k] === "object" && !Array.isArray(d[k]) ? (d[k] as Record<string, T>) : {});
    const ids = Array.isArray(d.selectedGarmentIds) ? (d.selectedGarmentIds as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 30) : [];
    const v = (k: string, set: (x: string) => void) => { const x = str(k); if (x !== undefined) set(x); };
    v("selectedCustomerId", setSelectedCustomerId); v("customerName", setCustomerName); v("customerPhone", setCustomerPhone);
    v("customerWhatsapp", setCustomerWhatsapp); v("customerAddress", setCustomerAddress); v("customerCity", setCustomerCity);
    v("eventName", setEventName); v("eventDate", setEventDate); v("pickupDate", setPickupDate); v("returnDueDate", setReturnDueDate);
    v("advanceStr", setAdvanceStr); v("depositStr", setDepositStr); v("receivedOn", setReceivedOn); v("bookingNotes", setBookingNotes);
    const pm = str("paymentMode");
    if (pm === "CASH" || pm === "UPI" || pm === "CARD" || pm === "BANK_TRANSFER") setPaymentMode(pm as PayMode);
    setExtraOn(d.extraOn === true);
    setPlanEdits(rec<PlanEdit>("planEdits"));
    setDepositEdits(rec<string>("depositEdits"));
    const st = typeof d.step === "number" && d.step >= 1 && d.step <= 4 ? d.step : 1;
    setStep(st);
    setSelectedGarmentIds(ids);
    // the costumes must be known again (name, photo, rent): ask for each; one that no longer exists is dropped
    ids.forEach((id) =>
      garmentsApi.getById(id).then(
        (g: GarmentDto) => {
          garmentCache.current.set(g.id, g);
          setGarments((prev) => (prev.some((x) => x.id === g.id) ? prev : [g, ...prev]));
        },
        () => setSelectedGarmentIds((prev) => prev.filter((x) => x !== id)),
      ),
    );
  }, []);

  useEffect(() => {
    if (!user || wipReady) return;
    let alive = true;
    (async () => {
      try {
        if (draftParam) {
          const d = await draftsApi.get(draftParam);
          if (!alive || !d.data) return;
          applyDraft(d.data);
          setDraftId(d.id);
          setDraftBanner({ text: `Draft by ${d.ownerName}, last saved ${new Date(d.updatedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}. Change anything, then press Save as draft, or finish the booking.` });
        } else if (!searchParams.get("sku") && !searchParams.get("customerId")) {
          const raw = localStorage.getItem(wipKey);
          const w = raw ? (JSON.parse(raw) as { savedAt?: number; data?: Record<string, unknown> }) : null;
          if (w?.data && typeof w.savedAt === "number" && Date.now() - w.savedAt < 24 * 3600_000) {
            applyDraft(w.data);
            setDraftBanner({ text: `We brought back what you were typing (saved ${new Date(w.savedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}).` });
          }
        }
      } catch {
        if (draftParam && alive) setDraftMsg({ ok: false, text: "That draft could not be opened. It may have been deleted." });
      } finally {
        if (alive) setWipReady(true);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // keep a copy in this browser one second after typing stops
  useEffect(() => {
    if (!wipReady || !wipKey || step === 5 || stopSaving.current) return;
    const t = setTimeout(() => {
      if (stopSaving.current) return;
      try {
        if (hasContent) localStorage.setItem(wipKey, JSON.stringify({ savedAt: Date.now(), data: JSON.parse(snapKey) }));
        else localStorage.removeItem(wipKey);
      } catch { /* storage full or blocked: the form still works */ }
    }, 1000);
    return () => clearTimeout(t);
  }, [snapKey, wipReady, wipKey, step, hasContent]);

  const startFresh = () => {
    stopSaving.current = true;
    try { localStorage.removeItem(wipKey); } catch { /* ignore */ }
    window.location.assign("/crm/bookings/new");
  };

  const saveDraft = async () => {
    if (!hasContent) return setDraftMsg({ ok: false, text: "Pick a costume or enter the customer first." });
    setDraftBusy(true);
    setDraftMsg(null);
    try {
      const title = [customerName.trim() || "No customer yet", selectedGarmentIds.slice(0, 2).join(", ") + (selectedGarmentIds.length > 2 ? "…" : ""), pickupDate ? formatDate(pickupDate) : ""].filter(Boolean).join(" · ").slice(0, 120);
      const body = { title, data: JSON.parse(snapKey) as Record<string, unknown> };
      const d = draftId ? await draftsApi.update(draftId, body) : await draftsApi.create(body);
      setDraftId(d.id);
      setDraftMsg({ ok: true, text: "Draft saved. Find it under Drafts in the menu." });
    } catch (err) {
      setDraftMsg({ ok: false, text: errMsg(err, "Could not save the draft.") });
    } finally {
      setDraftBusy(false);
    }
  };

  // "Checking availability" is only a momentary notice: it disappears as soon as the check finishes
  const waiting = stepErrorRaw === "Checking availability, wait a moment." || stepErrorRaw === "Checking, wait a moment.";
  const stepError = waiting && !quoting && quoteFresh ? null : stepErrorRaw;

  // Per-step validation
  // Step 1 = Costumes, Step 2 = Customer, Step 3 = Dates, Step 4 = Billing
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
      if (quoting || !quoteFresh) return "Checking availability, wait a moment.";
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
      if (quoting || !quoteFresh) return "Checking, wait a moment.";
      if (!quote) return "Wait for the amounts to load.";
      if (!inSync) return "The amounts on this screen and on the server are not the same. Refresh the page and try again, and tell the developer.";
      if (depositReceived > bill.depositTotal) return `Security deposit received cannot be more than the deposit (${formatINR(bill.depositTotal)}).`;
      if (advanceAmount + depositReceived > bill.grandTotal) {
        return `Advance + deposit cannot be more than the total (${formatINR(bill.grandTotal)}).`;
      }
      if (receivedOn && today && receivedOn > today) return "The 'received on' date cannot be in the future.";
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
        advance: { amount: advanceAmount, mode: paymentMode },
        notes: bookingNotes.trim() || undefined,
        rentPlans: quoteReq?.req.rentPlans,
        ...(quoteReq && Object.keys(quoteReq.req.deposits).length ? { deposits: quoteReq.req.deposits } : {}),
        ...(depositReceived > 0 ? { depositReceived } : {}),
        ...(receivedOn && (advanceAmount > 0 || depositReceived > 0) ? { receivedOn } : {}),
      });

      stopSaving.current = true;
      try { localStorage.removeItem(wipKey); } catch { /* ignore */ }
      if (draftId) draftsApi.delete(draftId).catch(() => undefined); // the draft has become a real booking
      setCreatedBookingId(res.id);
      setStep(5);
    } catch (err) {
      setSubmitError(errMsg(err, "Failed to create booking."));
    } finally {
      setSubmitting(false);
    }
  };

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
    const matchesPrice =
      priceBracket === "ALL" ||
      (priceBracket === "UNDER_2K" && g.rentalPrice < 2000) ||
      (priceBracket === "2K_5K" && g.rentalPrice >= 2000 && g.rentalPrice <= 5000) ||
      (priceBracket === "5K_PLUS" && g.rentalPrice > 5000);
    const matchesAvail = !availableOnly || g.status === "AVAILABLE";
    return matchesSearch && matchesCategory && matchesPrice && matchesAvail;
  });

  const groupedCatalog = useMemo(() => {
    const map = new Map<string, GarmentDto[]>();
    for (const g of filteredGarments) {
      const cat = g.category || "Other";
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(g);
    }
    return Array.from(map.entries()).map(([category, items]) => ({ category, items }));
  }, [filteredGarments]);

  const quickAddSuggestions = useMemo(() => {
    const pool = garments.filter((g) => !selectedGarmentIds.includes(g.id) && g.status === "AVAILABLE");
    const preferred = pool.filter((g) => /bridal|engagement|lehenga|gown/i.test(`${g.category} ${g.name}`));
    const source = preferred.length >= 4 ? preferred : pool;
    return source.slice(0, 4);
  }, [garments, selectedGarmentIds]);

  const rentalWindowDays = useMemo(() => {
    const a = Date.parse(pickupDate);
    const b = Date.parse(returnDueDate);
    if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 1;
    return Math.round((b - a) / 86400000) + 1;
  }, [pickupDate, returnDueDate]);

  return (
    <div className="max-w-7xl mx-auto space-y-3 px-1 sm:px-2 pb-24 xl:pb-10">
      {/* Slim Unified Wizard Top Bar (<=56px) */}
      <div className="surface px-3 py-2 min-h-[52px] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/crm/bookings"
            aria-label="Back to Rental Orders"
            className="p-2 rounded-lg border border-line hover:bg-subtle-hover text-ink-soft hover:text-ink transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="font-display font-semibold text-ink text-sm sm:text-base truncate">
            New Counter Booking
          </h1>
        </div>

        {/* Inline Step Pills */}
        {step < 5 && (
          <div className="hidden md:flex items-center gap-1 bg-subtle p-1 rounded-lg border border-line">
            {[
              { s: 1, title: "1. Outfits", icon: Shirt },
              { s: 2, title: "2. Client", icon: UserCheck },
              { s: 3, title: "3. Dates", icon: Calendar },
              { s: 4, title: "4. Billing", icon: Wallet },
            ].map((item) => {
              const Icon = item.icon;
              const isDone = step > item.s;
              const isCurrent = step === item.s;
              return (
                <button
                  key={item.s}
                  type="button"
                  onClick={() => goToStep(item.s)}
                  className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    isCurrent
                      ? "bg-accent text-accent-fg font-semibold shadow-2xs"
                      : isDone
                      ? "text-emerald-700 dark:text-emerald-400 font-medium hover:bg-surface"
                      : "text-ink-soft hover:text-ink"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.title}</span>
                </button>
              );
            })}
          </div>
        )}

        {step < 5 && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="md:hidden num text-[11px] font-semibold bg-accent-soft text-accent px-2 py-0.5 rounded-full">
              {step}/4
            </span>
            {draftBanner && (
              <button
                type="button"
                onClick={startFresh}
                title={draftBanner.text}
                className="text-[11px] font-medium text-ink-soft hover:text-ink underline cursor-pointer hidden sm:inline"
              >
                Start fresh
              </button>
            )}
            <button
              type="button"
              onClick={saveDraft}
              disabled={draftBusy}
              className="px-2.5 py-1.5 rounded-lg border border-line bg-surface hover:bg-subtle-hover text-ink-soft text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {draftBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Save draft</span>
            </button>
          </div>
        )}
      </div>

      {step < 5 && draftMsg && (
        <div role="status" className={`px-3 py-2 rounded-lg border text-xs ${draftMsg.ok ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800"}`}>{draftMsg.text}</div>
      )}

      {stepError && step < 5 && (
        <div
          role="alert"
          ref={(el) => el?.scrollIntoView({ block: "center", behavior: "smooth" })}
          className="px-3.5 py-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2 animate-in fade-in"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span className="font-medium">{stepError}</span>
        </div>
      )}

      {/* Conflicts Alert Banner (shown on Dates & Quote steps if schedule overlap is detected) */}
      {conflicts.length > 0 && (step === 3 || step === 4) && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl text-xs text-rose-900 dark:text-rose-200 space-y-2 animate-in fade-in">
          <div className="flex items-center gap-2 font-bold text-sm text-rose-800 dark:text-rose-300">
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
                  className="text-[10px] text-rose-700 dark:text-rose-300 underline font-semibold hover:text-rose-900 cursor-pointer ml-2 shrink-0"
                >
                  Remove Piece
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          STEP 1: CHOOSE OUTFITS — ABOVE-THE-FOLD SPLIT WORKSPACE
          ========================================================================= */}
      {step === 1 && (
        <div className="flex flex-col lg:flex-row gap-4 items-start">
          {/* Left: Sticky Filter Bar + Categorized Outfit Catalog */}
          <div className="flex-1 min-w-0 w-full space-y-3">
            {/* Tight Sticky Filter Bar: Search + Date Window + Quick Filters + Category Chips */}
            <div className="surface p-2.5 sm:p-3 sticky top-0 z-20 space-y-2 shadow-xs">
              <div className="flex flex-col sm:flex-row gap-2">
                {/* Search */}
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={garmentSearch}
                    onChange={(e) => setGarmentSearch(e.target.value)}
                    placeholder="Search SKU, outfit name, colour, rack..."
                    className="w-full pl-9 pr-8 py-2 bg-subtle border border-line rounded-lg text-xs text-ink placeholder-mute focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
                  />
                  <Search className="w-3.5 h-3.5 text-mute absolute left-3 top-2.5" />
                  {garmentSearch && (
                    <button
                      type="button"
                      onClick={() => setGarmentSearch("")}
                      aria-label="Clear search"
                      className="absolute right-0 top-0 w-8 h-8 flex items-center justify-center text-mute hover:text-ink"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Inline Date Window */}
                <div className="flex items-center gap-1.5 bg-subtle border border-line rounded-lg px-2 py-1 shrink-0">
                  <Calendar className="w-3.5 h-3.5 text-accent shrink-0" />
                  <input
                    type="date"
                    value={pickupDate}
                    onChange={(e) => {
                      const v = e.target.value;
                      setPickupDate(v);
                      if (v > returnDueDate) setReturnDueDate(v);
                    }}
                    aria-label="Pickup date"
                    className="num bg-transparent text-[11px] font-medium text-ink focus:outline-none w-[108px]"
                  />
                  <span className="text-mute text-xs">→</span>
                  <input
                    type="date"
                    value={returnDueDate}
                    min={pickupDate}
                    onChange={(e) => setReturnDueDate(e.target.value)}
                    aria-label="Return date"
                    className="num bg-transparent text-[11px] font-medium text-ink focus:outline-none w-[108px]"
                  />
                </div>
              </div>

              {/* Price Bracket + Availability + Category Chips */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs flex-1 min-w-0">
                  {uniqueCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                        selectedCategory === cat
                          ? "bg-accent text-accent-fg font-semibold"
                          : "bg-subtle hover:bg-subtle-hover text-ink-soft border border-line"
                      }`}
                    >
                      {cat === "ALL" ? `All (${filteredGarments.length})` : cat}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    value={priceBracket}
                    onChange={(e) => setPriceBracket(e.target.value as typeof priceBracket)}
                    aria-label="Filter by price"
                    className="bg-subtle border border-line rounded-lg px-2 py-1 text-[11px] font-medium text-ink focus:outline-none focus:border-accent"
                  >
                    <option value="ALL">All ₹</option>
                    <option value="UNDER_2K">Under ₹2k</option>
                    <option value="2K_5K">₹2k – ₹5k</option>
                    <option value="5K_PLUS">₹5k+</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setAvailableOnly((v) => !v)}
                    aria-pressed={availableOnly}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                      availableOnly
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-subtle text-ink-soft border-line hover:text-ink"
                    }`}
                  >
                    Available only
                  </button>

                  {loadingGarments && <Loader2 className="w-3.5 h-3.5 animate-spin text-accent shrink-0" />}
                </div>
              </div>
            </div>

            {!loadingGarments && garmentsError && (
              <div role="alert" className="p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 text-xs flex items-center justify-between gap-3">
                <span>{garmentsError} The list below may be incomplete.</span>
                <button type="button" onClick={() => setGarmentsReload((n) => n + 1)} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer">Try again</button>
              </div>
            )}

            {!loadingGarments && !garmentsError && filteredGarments.length === 0 ? (
              <div className="surface p-10 text-center text-xs text-mute space-y-2">
                <p>No costume found matching your filters.</p>
                {(garmentSearch || selectedCategory !== "ALL" || priceBracket !== "ALL" || availableOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setGarmentSearch("");
                      setSelectedCategory("ALL");
                      setPriceBracket("ALL");
                      setAvailableOnly(false);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-line bg-subtle text-ink font-medium cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              /* Categorized Collapsible Sections with Show 12 / Show All to prevent 92-item over-scrolling */
              <div className="space-y-4">
                {groupedCatalog.map(({ category, items }) => {
                  const isCollapsed = !!collapsedCategories[category];
                  const isExpanded = !!expandedCategories[category] || items.length <= 12;
                  const shownItems = isExpanded ? items : items.slice(0, 12);

                  return (
                    <section key={category} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedCategories((prev) => ({ ...prev, [category]: !prev[category] }))
                          }
                          className="flex items-center gap-2 text-left cursor-pointer group"
                        >
                          <span className="text-xs font-bold uppercase tracking-wider text-ink group-hover:text-accent transition-colors">
                            {category}
                          </span>
                          <span className="num text-[11px] font-medium px-2 py-0.5 rounded-full bg-subtle border border-line text-ink-soft">
                            {items.length}
                          </span>
                          <span className="text-[11px] text-mute">{isCollapsed ? "▸ Show" : "▾"}</span>
                        </button>

                        {!isCollapsed && items.length > 12 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCategories((prev) => ({ ...prev, [category]: !prev[category] }))
                            }
                            className="text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                          >
                            {isExpanded ? "Show 12" : `Show all (${items.length})`}
                          </button>
                        )}
                      </div>

                      {!isCollapsed && (
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3">
                          {shownItems.map((g) => {
                            const isSelected = selectedGarmentIds.includes(g.id);
                            const { sku, rackLabel } = parseSkuAndRack(g.id, g.rack, g.shelf);
                            return (
                              <article
                                key={g.id}
                                onClick={() => toggleGarment(g.id)}
                                className={`group relative overflow-hidden rounded-xl border transition-all cursor-pointer flex flex-col bg-surface ${
                                  isSelected
                                    ? "border-accent ring-2 ring-accent/40 shadow-sm"
                                    : "border-line hover:border-accent/40"
                                }`}
                              >
                                {/* 4:5 Portrait Catalogue Media */}
                                <div className="aspect-[4/5] relative overflow-hidden bg-subtle">
                                  <CostumeThumb
                                    src={g.mainPhotoUrl}
                                    alt={g.name}
                                    code={sku}
                                    className="absolute inset-0"
                                    imgClassName="group-hover:scale-105 transition-transform duration-500"
                                  />

                                  {/* Top-Left: Clean SKU */}
                                  <span className="num absolute top-2 left-2 z-10 font-semibold text-[10px] bg-black/75 text-white px-1.5 py-0.5 rounded backdrop-blur-xs">
                                    {sku}
                                  </span>

                                  {/* Top-Right: Selection Check */}
                                  <div
                                    className={`absolute top-2 right-2 z-10 w-6 h-6 rounded-md flex items-center justify-center transition-all ${
                                      isSelected
                                        ? "bg-accent text-accent-fg shadow-xs"
                                        : "bg-surface/90 border border-line text-transparent"
                                    }`}
                                  >
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                  </div>

                                  {/* Bottom-Left: Size */}
                                  <span className="num absolute bottom-2 left-2 z-10 text-[10px] font-semibold bg-surface/90 text-ink border border-line px-1.5 py-0.5 rounded-full backdrop-blur-xs">
                                    {g.size}
                                  </span>

                                  {/* Bottom-Right: Availability Status */}
                                  <div className="absolute bottom-2 right-2 z-10">
                                    <StatusBadge status={g.status} className="text-[10px] py-0.5 px-1.5 shadow-xs backdrop-blur-xs" />
                                  </div>
                                </div>

                                {/* Clean Card Body */}
                                <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                                  <div>
                                    <h3
                                      className="font-semibold text-xs sm:text-[13px] text-ink truncate"
                                      title={g.name}
                                    >
                                      {g.name}
                                    </h3>
                                    {rackLabel && (
                                      <div className="mt-1">
                                        <span className="inline-flex items-center gap-0.5 text-[10px] text-ink-soft bg-subtle border border-line px-1.5 py-0.5 rounded">
                                          <MapPin className="w-2.5 h-2.5 text-accent shrink-0" />
                                          <span className="num font-medium truncate">{rackLabel}</span>
                                        </span>
                                      </div>
                                    )}
                                  </div>

                                  <div className="pt-1.5 border-t border-line-soft flex items-baseline justify-between gap-1">
                                    <span className="num font-bold text-sm sm:text-base text-ink">
                                      {formatINR(g.rentalPrice)}
                                    </span>
                                    <span className="num text-[10.5px] font-medium text-mute">
                                      Dep {formatINR(g.securityDeposit)}
                                    </span>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tablet & Desktop (>=1024px) Non-Empty Sticky Right Summary Rail */}
          <aside className="hidden lg:flex flex-col w-72 xl:w-80 shrink-0 sticky top-4 surface p-4 space-y-3.5">
            {/* Rental Window Summary */}
            <div className="rounded-lg bg-subtle border border-line p-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-mute">Rental Window</div>
                <div className="num font-semibold text-ink truncate mt-0.5">
                  {formatDate(pickupDate)} → {formatDate(returnDueDate)}
                </div>
              </div>
              <span className="num text-[11px] font-semibold bg-accent-soft text-accent px-2 py-0.5 rounded-full shrink-0">
                {rentalWindowDays}d
              </span>
            </div>

            <div className="flex items-center justify-between border-b border-line-soft pb-2">
              <h2 className="text-sm font-semibold text-ink">Selected Outfits</h2>
              <span className="num text-xs font-semibold bg-accent-soft text-accent px-2 py-0.5 rounded-full">
                {selectedGarmentIds.length}
              </span>
            </div>

            {selectedCostumes.length === 0 ? (
              /* Popular Bridal & Engagement Quick-Add Strip (replaces dead blank space) */
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-ink-soft flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-accent" />
                  <span>Quick-Add Popular Outfits</span>
                </div>
                {quickAddSuggestions.length === 0 ? (
                  <p className="text-xs text-mute py-4 text-center">Select an outfit from the catalog.</p>
                ) : (
                  <div className="space-y-1.5">
                    {quickAddSuggestions.map((g) => {
                      const { sku } = parseSkuAndRack(g.id, g.rack, g.shelf);
                      return (
                        <div
                          key={g.id}
                          className="flex items-center gap-2.5 p-2 rounded-lg bg-subtle border border-line hover:border-accent/40 transition-colors"
                        >
                          <div className="w-9 h-11 rounded-md overflow-hidden bg-surface shrink-0 relative border border-line">
                            <CostumeThumb src={g.mainPhotoUrl} alt={g.name} code={sku} className="absolute inset-0" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-ink truncate">{g.name}</div>
                            <div className="num text-[10.5px] text-mute">
                              {sku} · <strong className="text-ink">{formatINR(g.rentalPrice)}</strong>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleGarment(g.id)}
                            aria-label={`Quick add ${g.name}`}
                            className="w-7 h-7 rounded-md bg-accent-soft text-accent hover:bg-accent hover:text-accent-fg flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {selectedCostumes.map((g) => {
                  const { sku } = parseSkuAndRack(g.id, g.rack, g.shelf);
                  return (
                    <div key={g.id} className="flex items-center gap-2.5 p-2 rounded-lg bg-subtle border border-line text-xs">
                      <div className="w-9 h-11 rounded-md overflow-hidden bg-surface shrink-0 relative border border-line">
                        <CostumeThumb src={g.mainPhotoUrl} alt={g.name} code={sku} className="absolute inset-0" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-ink truncate">{g.name}</div>
                        <div className="num text-[11px] text-mute">
                          {sku} · Rent {formatINR(g.rentalPrice)} · Dep {formatINR(g.securityDeposit)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleGarment(g.id)}
                        aria-label={`Remove ${g.name}`}
                        className="p-1 text-mute hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-2.5 border-t border-line-soft space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-ink-soft">Base Rent</span>
                <span className="num font-bold text-ink">{formatINR(totalBaseRent)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-soft">Refundable Deposit</span>
                <span className="num font-semibold text-ink-soft">{formatINR(totalBaseDeposit)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => goToStep(2)}
              className="w-full py-2.5 px-4 bg-accent hover:bg-accent-hover text-accent-fg font-semibold rounded-xl text-xs shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Next: Client Information</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </aside>

          {/* Mobile (<1024px) Sticky Bottom Selection Dock */}
          <div className="lg:hidden fixed bottom-16 md:bottom-0 left-0 right-0 z-30 border-t border-line bg-surface/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg">
            <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate">
                  {selectedGarmentIds.length === 0
                    ? "Select outfits to continue"
                    : `${selectedGarmentIds.length} ${selectedGarmentIds.length === 1 ? "Outfit" : "Outfits"} Selected`}
                </div>
                <div className="num text-[11px] text-mute truncate">
                  Rent <strong className="text-ink">{formatINR(totalBaseRent)}</strong> · Dep{" "}
                  <strong>{formatINR(totalBaseDeposit)}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="px-4 py-2.5 bg-accent hover:bg-accent-hover text-accent-fg font-semibold rounded-xl text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <span>Next: Client</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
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
              Next: Billing &rarr;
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
              Final Step: Billing
            </h2>
            <p className="text-xs text-mute mt-0.5">
              Check the rent and deposit, enter the money received, and confirm. The summary updates as you type.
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

          {/* Rent and deposit for each costume */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase text-ink-soft">
                {bill.days > 0 ? `Booked for ${bill.days} day${bill.days === 1 ? "" : "s"} (${formatDate(pickupDate)} to ${formatDate(returnDueDate)})` : "Booked days"}
              </div>
              {quoting || !quoteFresh ? <span className="inline-flex items-center gap-1 text-[10px] text-mute"><Loader2 className="w-3 h-3 animate-spin text-plum" />Checking dates…</span> : null}
            </div>

            {/* Extra days switch: off by default, so nothing extra is ever added unless it is switched on */}
            <div className="rent-card rounded-xl p-3 flex items-start gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={extraOn}
                aria-label="Charge extra for extra days"
                onClick={() => setExtraOn((v) => !v)}
                className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer ${extraOn ? "bg-plum" : "bg-stone-400"}`}
              >
                <span className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${extraOn ? "translate-x-5" : ""}`} />
              </button>
              <div className="text-xs">
                <div className="font-bold text-ink">Charge extra for extra days {extraOn ? "(ON)" : "(OFF)"}</div>
                <div className="text-ink-soft mt-0.5">
                  {extraOn
                    ? "Set how many days the rent covers and what each extra day costs."
                    : "OFF: the rent stays the same for all booked days. Nothing extra is added."}
                </div>
              </div>
            </div>

            {bill.items.map((it) => {
              const e = planEdits[it.id] ?? {};
              const changed = Object.keys(e).length > 0 || depositEdits[it.id] !== undefined;
              const box = "rent-field w-full min-h-11 p-2 rounded-xl font-mono font-bold text-right";
              const lbl = "block text-[10px] font-bold uppercase text-ink-soft";
              const digits = (v: string) => v.replace(/\D/g, "").slice(0, 8);
              return (
                <div key={it.id} className="rent-card rounded-xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 font-medium text-ink truncate">{it.id} · {it.name}</div>
                    <div className="font-mono font-bold text-ink shrink-0">{formatINR(it.total)}</div>
                  </div>
                  <div className="grid grid-cols-2 items-end gap-2">
                    <label className={lbl}>Rent (₹)
                      <input type="text" inputMode="numeric" placeholder="0" value={e.rent ?? String(it.listedRent)} onChange={(ev) => setPlan(it.id, { rent: digits(ev.target.value) })} className={box} aria-label={`Rent for ${it.id}`} />
                    </label>
                    <label className={lbl}>Security deposit (₹)
                      <input type="text" inputMode="numeric" placeholder="0" value={depositEdits[it.id] ?? String(it.listedDeposit)} onChange={(ev) => setDepositEdits((d) => ({ ...d, [it.id]: digits(ev.target.value) }))} className={box} aria-label={`Security deposit for ${it.id}`} />
                    </label>
                  </div>
                  <div className="text-[11px] text-ink-soft">
                    {it.deposit !== it.listedDeposit ? `Stock deposit is ${formatINR(it.listedDeposit)}. Changed for this booking. ` : "Deposit is from stock. Change it if the customer gives a different amount. "}
                    <b className="text-plum">Refundable</b>, given back after return.
                  </div>
                  {extraOn && (
                    <div className="grid grid-cols-2 items-end gap-2">
                      <label className={lbl}>Rent covers first (days)
                        <input type="text" inputMode="numeric" placeholder={String(rules.includedDays)} value={e.days ?? String(it.includedDays)} onChange={(ev) => setPlan(it.id, { days: digits(ev.target.value).slice(0, 2) })} className={box} aria-label={`Days the rent of ${it.id} covers`} />
                      </label>
                      <label className={lbl}>Each extra day ({it.unit === "pct" ? "% of rent" : "₹"})
                        <div className="relative">
                          <input type="text" inputMode="numeric" placeholder="0" value={e.extra ?? (it.unit === "pct" ? String(it.pct) : String(it.extraPerDay))} onChange={(ev) => setPlan(it.id, { extra: digits(ev.target.value) })} className={`${box} pr-14`} aria-label={`Extra day charge for ${it.id}`} />
                          <select
                            value={it.unit}
                            onChange={(ev) => setPlan(it.id, { unit: ev.target.value as "rs" | "pct", extra: undefined })}
                            className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-12 rounded-lg border border-line bg-transparent px-1 text-xs font-bold text-plum cursor-pointer"
                            aria-label="Extra day charge unit"
                          >
                            <option value="rs">₹</option>
                            <option value="pct">%</option>
                          </select>
                        </div>
                      </label>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-ink-soft">
                    <span>
                      {extraOn
                        ? it.extraDays > 0
                          ? `Rent ${formatINR(it.baseRent)} for the first ${it.includedDays} day${it.includedDays === 1 ? "" : "s"}, plus ${it.extraDays} extra day${it.extraDays === 1 ? "" : "s"} × ${formatINR(it.extraPerDay)} = ${formatINR(it.extraTotal)}.`
                          : `Rent ${formatINR(it.baseRent)} covers ${it.includedDays} day${it.includedDays === 1 ? "" : "s"}. This booking is ${bill.days} day${bill.days === 1 ? "" : "s"}, so nothing extra.`
                        : `Rent ${formatINR(it.baseRent)} for all ${bill.days} day${bill.days === 1 ? "" : "s"}.`}
                    </span>
                    {changed && (
                      <button type="button" onClick={() => { setPlanEdits((r) => { const n = { ...r }; delete n[it.id]; return n; }); setDepositEdits((r) => { const n = { ...r }; delete n[it.id]; return n; }); }} className="min-h-11 px-2 font-semibold text-plum hover:underline cursor-pointer shrink-0">
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Money received now */}
          <div className="space-y-3 text-xs">
            <div className="text-[11px] font-bold uppercase text-ink-soft">Money received now</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">Rent advance received (₹)</label>
                <input
                  type="text" inputMode="numeric" placeholder="0" value={advanceStr}
                  onChange={(e) => setAdvanceStr(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  className="rent-field w-full min-h-11 p-2.5 rounded-xl font-mono font-bold text-right" aria-label="Rent advance received now"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">Security deposit received (₹)</label>
                <div className="flex gap-2">
                  <input
                    type="text" inputMode="numeric" placeholder="0" value={depositStr}
                    onChange={(e) => setDepositStr(e.target.value.replace(/\D/g, "").slice(0, 8))}
                    className="rent-field w-full min-h-11 p-2.5 rounded-xl font-mono font-bold text-right" aria-label="Security deposit received now"
                  />
                  {bill.depositTotal > 0 && (
                    <button type="button" onClick={() => setDepositStr(String(bill.depositTotal))} className="shrink-0 min-h-11 px-3 rounded-xl border border-line font-semibold text-plum hover:bg-ivory cursor-pointer">
                      Full deposit
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">Money received on (just a reminder)</label>
                <input
                  type="date" value={receivedOn} max={today || undefined} onChange={(e) => setReceivedOn(e.target.value)}
                  className="rent-field w-full min-h-11 p-2.5 rounded-xl font-mono" aria-label="Date the money was received"
                />
                <div className="text-[10px] text-ink-soft mt-1">Only a note for you. It does not change any amount or report.</div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">Payment mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PayMode)}
                  className="rent-field w-full min-h-11 p-2.5 rounded-xl font-medium"
                >
                  <option value="UPI">UPI / GPay / PhonePe</option>
                  <option value="CASH">Cash at Counter</option>
                  <option value="CARD">Debit / Credit Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer / IMPS</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase tracking-wider mb-1">Booking remarks / fitting notes</label>
              <input
                type="text" value={bookingNotes} onChange={(e) => setBookingNotes(e.target.value)}
                placeholder="e.g. Alter blouse waist by 1 inch"
                className="rent-field w-full min-h-11 p-2.5 rounded-xl"
              />
            </div>
          </div>

          {/* Summary: every amount with the reason beside it */}
          {quoteError ? (
            <div role="alert" className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{quoteError}</span>
            </div>
          ) : bill.days > 0 ? (
            (() => {
              const row = "flex justify-between gap-3 text-ink-soft";
              const val = "font-mono font-semibold text-ink shrink-0";
              const note = "text-[10px] text-mute";
              const covers = Array.from(new Set(bill.items.map((i) => i.includedDays)));
              const withExtra = bill.items.filter((i) => i.extraDays > 0);
              return (
                <div className="p-4 bg-ivory border border-line rounded-xl space-y-2 text-xs">
                  <div className="text-[11px] font-bold uppercase text-ink-soft">Summary</div>
                  <div>
                    <div className={row}><span>Rent{!extraOn || covers.length !== 1 ? ` (${bill.days} day${bill.days === 1 ? "" : "s"})` : ` (first ${covers[0]} day${covers[0] === 1 ? "" : "s"})`}:</span><span className={val}>{formatINR(bill.rentSum)}</span></div>
                    <div className={note}>{extraOn ? "Rent for the days it covers." : `Same rent for all ${bill.days} day${bill.days === 1 ? "" : "s"}.`}</div>
                  </div>
                  {extraOn && bill.extraSum > 0 && (
                    <div>
                      <div className={row}>
                        <span>Extra charge{withExtra.length === 1 ? ` (${withExtra[0].extraDays} extra day${withExtra[0].extraDays === 1 ? "" : "s"} × ${formatINR(withExtra[0].extraPerDay)})` : ""}:</span>
                        <span className={val}>{formatINR(bill.extraSum)}</span>
                      </div>
                      {withExtra.length > 1 && withExtra.map((i) => (
                        <div key={i.id} className={note}>{i.id}: {i.extraDays} extra day{i.extraDays === 1 ? "" : "s"} × {formatINR(i.extraPerDay)} = {formatINR(i.extraTotal)}</div>
                      ))}
                    </div>
                  )}
                  {bill.depositTotal > 0 && (
                    <div>
                      <div className={row}><span>Security deposit <b className="text-plum">(refundable)</b>:</span><span className={val}>{formatINR(bill.depositTotal)}</span></div>
                      <div className={note}>The customer&apos;s money. Given back after the costume is returned.</div>
                    </div>
                  )}
                  <div className="pt-2 border-t border-line flex justify-between font-bold text-sm text-ink">
                    <span>Total:</span>
                    <span className="font-mono text-plum">{formatINR(bill.grandTotal)}</span>
                  </div>
                  {bill.advance > 0 && (
                    <div className="flex justify-between text-emerald-800 [html[data-theme='dark']_&]:text-[#8FC0A3] font-semibold">
                      <span>Rent advance received:</span>
                      <span className="font-mono">− {formatINR(bill.advance)}</span>
                    </div>
                  )}
                  {bill.depositReceived > 0 && (
                    <div className="flex justify-between text-emerald-800 [html[data-theme='dark']_&]:text-[#8FC0A3] font-semibold">
                      <span>Security deposit received:</span>
                      <span className="font-mono">− {formatINR(bill.depositReceived)}</span>
                    </div>
                  )}
                  <div className="due-banner p-2.5 rounded-lg mt-2">
                    <div className="flex items-center justify-between font-bold">
                      <span>Final amount to collect:</span>
                      <span className="font-mono text-base">{formatINR(bill.balanceDue)}</span>
                    </div>
                    {bill.balanceDue > 0 && (
                      <div className="text-[11px] mt-0.5 opacity-90">
                        Of this: rent {formatINR(bill.rentDue)}{bill.depositDue > 0 ? ` + refundable deposit ${formatINR(bill.depositDue)}` : ""}.
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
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
              disabled={submitting || !inSync || conflicts.length > 0}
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
              <strong className="text-ink">{formatINR(advanceAmount + depositReceived)}</strong> (rent advance {formatINR(advanceAmount)}{depositReceived > 0 ? `, security deposit ${formatINR(depositReceived)}` : ""}) recorded in payment ledger.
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
              `• Total (rent + refundable deposit): ₹${bill.grandTotal}\n` +
              `• ✅ *Rent Advance Received:* ₹${advanceAmount} (${paymentMode})\n` +
              (depositReceived > 0 ? `• 🛡️ *Security Deposit Received (refundable):* ₹${depositReceived}\n` : ``) +
              `• ⚠️ *Final Amount to Collect:* *₹${bill.balanceDue}*\n` +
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
