"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Users,
  Search,
  Plus,
  Phone,
  MessageCircle,
  MapPin,
  Wallet,
  Calendar,
  X,
  History,
  ShieldCheck,
  ChevronRight,
  ClipboardList,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Grid,
  List,
} from "lucide-react";
import { customersApi } from "@/lib/api";
import { notify, askMasterCode } from "@/lib/notify";
import { formatINR, formatDate, plural, errMsg } from "@/lib/utils";
import type { CustomerDto } from "@/types/api";
import { useAuth } from "@/context/AuthContext";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { SizePicker } from "@/components/ui/SizePicker";

function CustomersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAdmin } = useAuth();
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null); // set while editing an existing customer
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Selected customer for Full Details Bottom Sheet / Modal
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDto | null>(null);

  // New Customer Form State
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Bargarh");
  const [pincode, setPincode] = useState("768028");
  const [size, setSize] = useState("");
  const [notes, setNotes] = useState("");

  // View mode: table or cards + quick filter
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [quickFilter, setQuickFilter] = useState<"ALL" | "RETURNING" | "WITH_BALANCE" | "ZERO_ORDERS">("ALL");

  // Deep link from the header search: /crm/customers?id=CUST-001
  useEffect(() => {
    const id = searchParams.get("id");
    if (!id) return;
    customersApi.getById(id).then((cust) => setSelectedCustomer(cust)).catch(() => { });
  }, [searchParams]);

  const closeCustomer = () => {
    setSelectedCustomer(null);
    if (searchParams.get("id")) router.replace("/crm/customers");
  };

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await customersApi.list(searchTerm.trim() || undefined, 100);
      setCustomers(res.items || []);
    } catch (err) {
      console.error("Failed to load customers:", err);
    } finally {
      setLoading(false);
    }
  }, [searchTerm]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCustomers();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadCustomers]);

  // Derived metrics for KPI Summary Row
  const totalActiveRentals = customers.reduce((acc, c) => acc + (c.activeRentals || 0), 0);
  const totalHeldDeposits = customers.reduce((acc, c) => acc + (c.depositsHeld || 0), 0);

  const openEdit = (c: CustomerDto) => {
    setEditId(c.id);
    setName(c.name);
    setPhone(c.phone);
    setWhatsapp(c.whatsapp ?? "");
    setAddress(c.address ?? "");
    setCity(c.city ?? "");
    setPincode(c.pincode ?? "");
    setSize(c.size ?? "");
    setNotes(c.notes ?? "");
    setError(null);
    setSelectedCustomer(null);
    setShowAddModal(true);
  };

  const deleteCustomer = async (c: CustomerDto) => {
    const code = await askMasterCode(`Permanently delete customer ${c.name} (${c.phone})? Only possible if they have no bookings. This cannot be undone.`);
    if (!code) return;
    try {
      await customersApi.remove(c.id, code);
      setSelectedCustomer(null);
      notify("Customer deleted");
      await loadCustomers();
    } catch (err) {
      notify(errMsg(err, "Could not delete customer"));
    }
  };

  const closeAddModal = () => {
    setEditId(null);
    setShowAddModal(false);
    setError(null);
    setName("");
    setPhone("");
    setWhatsapp("");
    setAddress("");
    setCity("Bargarh");
    setPincode("768028");
    setSize("");
    setNotes("");
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setError("Name and Phone are mandatory");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || phone.trim(),
        address: address.trim() || undefined,
        city: city.trim() || "Bargarh",
        pincode: pincode.trim() || undefined,
        size: size.trim() || undefined,
        notes: notes.trim() || undefined,
      };
      if (editId) await customersApi.update(editId, payload);
      else {
        // same phone already saved: do not pretend to register again (the server would only fill blanks)
        const tail10 = (v: string) => v.replace(/\D/g, "").slice(-10);
        const found = (await customersApi.list(payload.phone, 5)).items.find((c) => tail10(c.phone) === tail10(payload.phone));
        if (found) {
          setError(`This phone number is already saved for ${found.name} (${found.id}). Search for them, open View Profile and use Edit.`);
          setSaving(false);
          return;
        }
        await customersApi.createOrUpdate(payload);
      }

      closeAddModal();
      await loadCustomers();
    } catch (err) {
      setError(errMsg(err, "Failed to save customer"));
    } finally {
      setSaving(false);
    }
  };

  const getCleanPhone = (p: string) => p.replace(/\D/g, "").slice(-10);

  const AVATAR_COLORS = [
    "bg-accent-soft text-accent border-accent-border",
    "bg-subtle text-ink-soft border-line",
    "bg-emerald-50 text-emerald-700 border-emerald-200 [html[data-theme='dark']_&]:bg-[#8FC0A3]/12 [html[data-theme='dark']_&]:text-[#8FC0A3] [html[data-theme='dark']_&]:border-[#8FC0A3]/25",
    "bg-amber-50 text-amber-800 border-amber-200 [html[data-theme='dark']_&]:bg-[#DB9561]/14 [html[data-theme='dark']_&]:text-[#E6C7A8] [html[data-theme='dark']_&]:border-[#DB9561]/28",
    "bg-indigo-50 text-indigo-700 border-indigo-200 [html[data-theme='dark']_&]:bg-[#C371A1]/14 [html[data-theme='dark']_&]:text-[#D8A4C4] [html[data-theme='dark']_&]:border-[#C371A1]/28",
  ];

  const getAvatarStyle = (id: string) => {
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
  };

  /** Display-only trust tier from order count (no stored field, nothing sent to the server). */
  const trustBadge = (n: number) =>
    n >= 5
      ? { label: "Loyal client", cls: "bg-accent-soft text-accent border-accent-border", icon: ShieldCheck }
      : n >= 2
        ? { label: "Returning", cls: "bg-amber-50 text-amber-800 border-amber-200 [html[data-theme='dark']_&]:bg-[#DB9561]/14 [html[data-theme='dark']_&]:text-[#E6C7A8] [html[data-theme='dark']_&]:border-[#DB9561]/28", icon: CheckCircle2 }
        : n === 1
          ? { label: "First order", cls: "bg-indigo-50 text-indigo-700 border-indigo-200 [html[data-theme='dark']_&]:bg-[#C371A1]/14 [html[data-theme='dark']_&]:text-[#D8A4C4] [html[data-theme='dark']_&]:border-[#C371A1]/28", icon: CheckCircle2 }
          : { label: "New contact", cls: "bg-subtle text-ink-soft border-line", icon: Users };

  const initials = (n: string) =>
    n
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("");

  const duplicateNameKeys = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of customers) {
      const k = c.name.trim().toLowerCase();
      if (k) counts.set(k, (counts.get(k) || 0) + 1);
    }
    return new Set(Array.from(counts.entries()).filter(([, n]) => n > 1).map(([k]) => k));
  }, [customers]);

  const filteredCustomers = React.useMemo(() => {
    return customers.filter((c) => {
      if (quickFilter === "RETURNING") return c.totalBookings >= 2;
      if (quickFilter === "WITH_BALANCE") return (c.depositsHeld || 0) > 0 || (c.activeRentals || 0) > 0;
      if (quickFilter === "ZERO_ORDERS") return c.totalBookings === 0;
      return true;
    });
  }, [customers, quickFilter]);

  return (
    <div className="space-y-5 animate-in fade-in">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="eyebrow text-accent">CLIENT BOOK</span>
          <div className="flex items-center gap-2.5 mt-1 flex-wrap">
            <h1 className="text-[24px] md:text-[28px] font-semibold tracking-[-0.02em] text-ink">Customer Directory</h1>
            <span className="num text-[11px] font-semibold bg-accent-soft text-accent border border-accent-border px-2.5 py-0.5 rounded-full">
              {customers.length >= 100 ? "100+ clients" : plural(filteredCustomers.length, "client")}
            </span>
          </div>
          <p className="text-xs text-ink-soft mt-1 max-w-xl">
            Client profiles, <span className="font-semibold text-ink">{plural(totalActiveRentals, "active rental")}</span>, verified contact channels, and deposit ledgers.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2 min-h-10 text-sm rounded-full transition-all shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Customer</span>
        </button>
      </div>

      {/* 2. Clean KPI Summary Row (top indicator pills, no heavy bottom bars) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: "Total Clients", value: customers.length, hint: "Registered boutique contacts", icon: Users, pill: "bg-accent-soft text-accent" },
          { label: "Active Rentals Out", value: totalActiveRentals, hint: "Pieces currently with clients", icon: ClipboardList, pill: "bg-violet-500/15 text-violet-600 dark:text-violet-400" },
          { label: "Held Deposits Ledger", value: formatINR(totalHeldDeposits), hint: "Refundable security held", icon: Wallet, pill: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
        ].map((kpi) => {
          const KpiIcon = kpi.icon;
          return (
            <div key={kpi.label} className="surface p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-mute">{kpi.label}</div>
                <div className="num text-xl font-bold text-ink mt-0.5">{kpi.value}</div>
                <div className="text-[11px] text-ink-soft truncate">{kpi.hint}</div>
              </div>
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${kpi.pill}`}>
                <KpiIcon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. Unified Listing Container */}
      <div className="surface overflow-hidden">
        {/* Search, Quick Filter Chips & View Controls */}
        <div className="p-3 md:p-3.5 border-b border-line bg-surface space-y-2.5">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by customer name, 10-digit mobile number, or address..."
                className="w-full pl-9 pr-9 py-2 bg-subtle border border-line rounded-lg text-xs font-medium text-ink placeholder-mute focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-all"
              />
              <Search className="w-3.5 h-3.5 text-mute absolute left-3 top-2.5" />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  aria-label="Clear search"
                  className="absolute right-0 top-0 w-8 h-8 flex items-center justify-center text-mute hover:text-ink"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
              <div className="flex items-center p-0.5 bg-subtle border border-line rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-pressed={viewMode === "grid"}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === "grid"
                      ? "bg-surface text-accent font-semibold shadow-2xs"
                      : "text-ink-soft hover:text-ink"
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  aria-pressed={viewMode === "table"}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === "table"
                      ? "bg-surface text-accent font-semibold shadow-2xs"
                      : "text-ink-soft hover:text-ink"
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Table</span>
                </button>
              </div>
            </div>
          </div>

          {/* Quick Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "RETURNING", label: "Returning" },
                { id: "WITH_BALANCE", label: "With Balance" },
                { id: "ZERO_ORDERS", label: "0 Orders" },
              ] as const
            ).map((chip) => {
              const active = quickFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setQuickFilter(chip.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer border ${
                    active
                      ? "bg-accent text-accent-fg border-accent font-semibold"
                      : "bg-subtle text-ink-soft border-line hover:text-ink"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Content Body */}
        {loading ? (
          <div className="p-12 text-center bg-surface">
            <Loader2 className="w-6 h-6 animate-spin text-accent mx-auto mb-2" />
            <div className="text-xs text-ink-soft">Loading customer records...</div>
          </div>
        ) : filteredCustomers.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No customers found"
            hint="Try clearing filters or searching a different mobile number or customer name."
            action={
              quickFilter !== "ALL" || searchTerm ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuickFilter("ALL");
                    setSearchTerm("");
                  }}
                  className="px-4 py-2 rounded-lg border border-line bg-subtle text-ink text-xs font-semibold cursor-pointer"
                >
                  Reset filters
                </button>
              ) : (
                <button
                  onClick={() => setShowAddModal(true)}
                  className="btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add New Customer
                </button>
              )
            }
          />
        ) : viewMode === "table" ? (
          /* Table View */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-subtle border-b border-line text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                  <th className="py-3 px-4">Client ID &amp; Name</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Phone / WhatsApp</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4 text-center">Orders</th>
                  <th className="py-3 px-4 text-right">Deposit Held</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft text-xs">
                {filteredCustomers.map((c) => {
                  const cleanPhone = getCleanPhone(c.phone);
                  const trust = trustBadge(c.totalBookings);
                  const TrustIcon = trust.icon;
                  const isDup = duplicateNameKeys.has(c.name.trim().toLowerCase());
                  return (
                    <tr key={c.id} className="hover:bg-subtle/60 transition-colors group">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 ${getAvatarStyle(c.id)}`}>
                            {initials(c.name) || "?"}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="num text-[10px] text-mute font-semibold">{c.id}</span>
                              {isDup && (
                                <span className="text-[9.5px] font-medium px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                  Possible duplicate
                                </span>
                              )}
                            </div>
                            <span className="font-semibold text-ink">{c.name}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${trust.cls}`}>
                          <TrustIcon className="w-3 h-3" />
                          {trust.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <a href={`tel:${cleanPhone}`} className="num font-semibold text-ink hover:text-accent">
                            +91 {cleanPhone}
                          </a>
                          <a
                            href={`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
                              `Namaste ${c.name} ji, Barnali Fashion Bargarh se aapka swagat hai.`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center hover:bg-emerald-500/25 transition-colors"
                            title="Chat on WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-[200px] truncate text-ink-soft">
                        {c.address ? `${c.address}, ${c.city}` : c.city || "—"}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span className={`num font-semibold ${c.totalBookings > 0 ? "text-ink" : "text-mute"}`}>{c.totalBookings}</span>
                        {c.activeRentals > 0 && (
                          <span className="num ml-1.5 text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-full font-semibold">
                            {c.activeRentals} active
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span className={`num font-semibold text-sm ${c.depositsHeld > 0 ? "text-amber-600 dark:text-amber-400" : "text-mute"}`}>
                          {formatINR(c.depositsHeld)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedCustomer(c)}
                            className="px-3 min-h-8 rounded-lg border border-line bg-subtle hover:bg-subtle-hover text-ink-soft text-xs font-medium transition-colors cursor-pointer"
                          >
                            View Profile
                          </button>
                          <Link
                            href={`/crm/bookings/new?customerId=${c.id}&name=${encodeURIComponent(c.name)}&phone=${cleanPhone}`}
                            className="px-3 min-h-8 rounded-lg bg-accent hover:bg-accent-hover text-accent-fg text-xs font-semibold inline-flex items-center transition-colors"
                          >
                            New Booking
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* Clean 3-Layer Cards Grid: 1-col Mobile, 2-col Tablet, 3-col Desktop */
          <div className="p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 bg-subtle/40">
            {filteredCustomers.map((c) => {
              const cleanPhone = getCleanPhone(c.phone);
              const trust = trustBadge(c.totalBookings);
              const TrustIcon = trust.icon;
              const isDup = duplicateNameKeys.has(c.name.trim().toLowerCase());
              const locationLine = c.address ? `${c.address}, ${c.city}` : c.city || "Bargarh, Odisha";
              const spentVal = isAdmin && c.totalSpent !== undefined ? c.totalSpent : null;
              return (
                <article key={c.id} className="surface p-4 flex flex-col gap-3">
                  {/* Layer 1: Header (Avatar + Name + ID + Status Pill) */}
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 ${getAvatarStyle(c.id)}`}>
                      {initials(c.name) || "?"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-semibold text-sm sm:text-[15px] text-ink leading-tight truncate">{c.name}</h3>
                        <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${trust.cls}`}>
                          <TrustIcon className="w-3 h-3" />
                          {trust.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="num text-[10.5px] text-mute font-medium">{c.id}</span>
                        {isDup && (
                          <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            Possible duplicate
                          </span>
                        )}
                        {c.activeRentals > 0 && (
                          <span className="num text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            · {c.activeRentals} active
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Layer 2: Single Crisp Contact Line */}
                  <div className="flex items-center gap-2 text-xs text-ink-soft truncate">
                    <a href={`tel:${cleanPhone}`} className="num font-semibold text-ink hover:text-accent shrink-0">
                      +91 {cleanPhone}
                    </a>
                    <span className="text-mute">·</span>
                    <span className="truncate">{locationLine}</span>
                  </div>

                  {/* Layer 3: 3-Column Metrics Strip */}
                  <div className="grid grid-cols-3 gap-2 bg-subtle border border-line rounded-xl p-2.5 text-center">
                    <div>
                      <span className="text-[10px] font-medium text-mute block">Orders</span>
                      <span className={`num font-bold text-base leading-tight ${c.totalBookings > 0 ? "text-ink" : "text-mute"}`}>
                        {c.totalBookings}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-mute block">Deposit Held</span>
                      <span className={`num font-bold text-base leading-tight ${c.depositsHeld > 0 ? "text-amber-600 dark:text-amber-400" : "text-mute"}`}>
                        {formatINR(c.depositsHeld)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-mute block">Spent</span>
                      <span className={`num font-bold text-base leading-tight ${spentVal && spentVal > 0 ? "text-ink" : "text-mute"}`}>
                        {spentVal !== null ? formatINR(spentVal) : "—"}
                      </span>
                    </div>
                  </div>

                  {/* Footer: WhatsApp + View Profile + New Booking */}
                  <div className="flex items-center gap-2 mt-auto pt-0.5">
                    <a
                      href={`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
                        `Namaste ${c.name} ji, Barnali Fashion Bargarh se aapka swagat hai.`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-9 h-9 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 rounded-lg transition-colors flex items-center justify-center shrink-0"
                      title="Open WhatsApp chat"
                      aria-label={`WhatsApp ${c.name}`}
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>

                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(c)}
                      className="flex-1 min-h-9 border border-line bg-subtle hover:bg-subtle-hover text-ink-soft hover:text-ink font-medium rounded-lg text-xs transition-colors cursor-pointer"
                    >
                      View Profile
                    </button>

                    <Link
                      href={`/crm/bookings/new?customerId=${c.id}&name=${encodeURIComponent(c.name)}&phone=${cleanPhone}`}
                      className="flex-1 min-h-9 inline-flex items-center justify-center bg-accent hover:bg-accent-hover text-accent-fg font-semibold rounded-lg text-xs transition-colors shadow-2xs"
                    >
                      New Booking
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Customer Detail Bottom Sheet / Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[60] animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-md w-full p-5 border border-line shadow-2xl space-y-4 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <div>
                <span className="num text-xs text-plum font-bold">
                  {selectedCustomer.id}
                </span>
                <h3 className="font-display font-semibold text-lg text-ink">
                  {selectedCustomer.name}
                </h3>
              </div>
              <button
                onClick={closeCustomer}
                className="w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-mute hover:text-ink hover:bg-ivory-deep"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-ivory rounded-xl border border-line space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-ink-soft">Phone:</span>
                  <a
                    href={`tel:${selectedCustomer.phone}`}
                    className="num font-bold text-plum"
                  >
                    +91 {getCleanPhone(selectedCustomer.phone)}
                  </a>
                </div>
                {selectedCustomer.size && (
                  <div className="flex items-center justify-between">
                    <span className="text-ink-soft">Size:</span>
                    <span className="font-bold text-ink">{selectedCustomer.size}</span>
                  </div>
                )}
                {selectedCustomer.address && (
                  <div className="flex items-center justify-between">
                    <span className="text-ink-soft">Address:</span>
                    <span className="font-medium text-ink">
                      {selectedCustomer.address}, {selectedCustomer.city} {selectedCustomer.pincode}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-ink-soft">Member Since:</span>
                  <span className="num text-ink">
                    {formatDate(selectedCustomer.createdAt)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="p-3 bg-amber-100/60 border border-amber-200 rounded-xl">
                  <span className="text-[10px] text-amber-800 font-bold uppercase tracking-wider">
                    Security Deposit Held
                  </span>
                  <div className="num font-bold text-base text-amber-800 mt-0.5">
                    {formatINR(selectedCustomer.depositsHeld)}
                  </div>
                </div>

                <div className="p-3 bg-ivory border border-line rounded-xl">
                  <span className="text-[10px] text-ink-soft font-bold uppercase tracking-wider">
                    Total Bookings
                  </span>
                  <div className="num font-bold text-base text-ink mt-0.5">
                    {selectedCustomer.totalBookings}
                  </div>
                </div>
              </div>

              {selectedCustomer.notes && (
                <div>
                  <span className="text-[10px] font-bold text-mute uppercase tracking-wider">Customer Notes</span>
                  <p className="text-ink mt-1 bg-ivory p-2.5 rounded-xl border border-line">
                    {selectedCustomer.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-line">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => deleteCustomer(selectedCustomer)}
                  className="px-3 py-2.5 border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold rounded-xl text-xs cursor-pointer"
                >
                  Delete
                </button>
              )}
              <button
                type="button"
                onClick={() => openEdit(selectedCustomer)}
                className="px-4 py-2.5 bg-ivory hover:bg-ivory-deep text-ink-soft border border-line font-semibold rounded-xl text-center text-xs transition-colors cursor-pointer"
              >
                Edit
              </button>
              <Link
                href={`/crm/bookings?q=${selectedCustomer.phone}`}
                onClick={closeCustomer}
                className="flex-1 py-2.5 bg-ivory hover:bg-ivory-deep text-ink-soft border border-line font-semibold rounded-xl text-center text-xs transition-colors"
              >
                Booking History
              </Link>
              <Link
                href={`/crm/bookings/new?customerId=${selectedCustomer.id}&name=${encodeURIComponent(
                  selectedCustomer.name
                )}&phone=${getCleanPhone(selectedCustomer.phone)}`}
                onClick={closeCustomer}
                className="flex-1 py-2.5 bg-plum hover:bg-plum-dark text-white font-semibold rounded-xl text-center text-xs shadow-xs transition-colors"
              >
                Create Booking
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Add New Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[60] animate-in fade-in">
          <div className="bg-surface rounded-2xl max-w-md w-full p-5 border border-line shadow-2xl space-y-4 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <div>
                <h3 className="font-display font-semibold text-ink text-base">{editId ? "Edit Customer" : "Register New Customer"}</h3>
                <p className="text-[11px] text-ink-soft">Saves customer profile into live database</p>
              </div>
              <button
                onClick={closeAddModal}
                className="w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-mute hover:text-ink hover:bg-ivory-deep"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-800 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleAddCustomer} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Customer Full Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Smt. Priyadarshini Meher"
                  className="w-full px-3 min-h-10 bg-ivory border border-line rounded-xl focus:outline-none focus:border-plum font-medium text-ink"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                    Phone Number (10-Digit) *
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    maxLength={10}
                    className="w-full px-3 min-h-10 bg-ivory border border-line rounded-xl focus:outline-none focus:border-plum num font-semibold text-ink"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                    WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="Same as phone"
                    maxLength={10}
                    className="w-full px-3 min-h-10 bg-ivory border border-line rounded-xl focus:outline-none focus:border-plum num text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Local Address / Landmark
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Near Bhatli Chowk, Ward 4"
                  className="w-full px-3 min-h-10 bg-ivory border border-line rounded-xl focus:outline-none focus:border-plum font-medium text-ink"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                    City / Town
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 min-h-10 bg-ivory border border-line rounded-xl focus:outline-none focus:border-plum font-medium text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                    PIN Code
                  </label>
                  <input
                    type="text" inputMode="numeric" pattern="[0-9]*"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    className="w-full px-3 min-h-10 bg-ivory border border-line rounded-xl focus:outline-none focus:border-plum font-medium num text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Customer Size (what size she / he wears)
                </label>
                <SizePicker value={size} onChange={setSize} />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Customer Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. VIP client, preferred size L"
                  className="w-full px-3 min-h-10 bg-ivory border border-line rounded-xl focus:outline-none focus:border-plum font-medium text-ink"
                />
              </div>

              <div className="flex items-center gap-3 pt-3 border-t border-line">
                <button
                  type="button"
                  onClick={closeAddModal}
                  className="flex-1 py-2.5 rounded-xl border border-line bg-white hover:bg-ivory-deep text-ink-soft font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 bg-plum hover:bg-plum-dark text-white rounded-xl font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-gold-soft" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Save Customer</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CustomersPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-mute">Loading customers...</div>}>
      <CustomersContent />
    </Suspense>
  );
}
