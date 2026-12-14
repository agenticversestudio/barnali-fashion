"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { BrandMark } from "@/components/ui/BrandMark";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Search,
  Menu,
  X,
  User,
  ChevronDown,
  RotateCcw,
  Sparkles,
  Shirt,
  Users as UsersIcon,
  ClipboardList,
  CalendarDays,
  LayoutDashboard,
  AlertTriangle,
  Clock,
  MapPin,
  Phone,
  Check,
  LogOut,
  Coins,
  IndianRupee,
  Receipt,
  BarChart3,
  Shield,
  Settings,
  Plus,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { alertsApi, garmentsApi, bookingsApi, customersApi } from "@/lib/api";
import type { AlertDto, GarmentDto, BookingDto, CustomerDto, Role } from "@/types/api";

export function CrmHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAdmin, isStaff, logout } = useAuth();
  const [alerts, setAlerts] = useState<AlertDto[]>([]);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showMobileDrawer, setShowMobileDrawer] = useState(false);

  useEffect(() => {
    const openDrawer = () => setShowMobileDrawer(true);
    window.addEventListener("bf-open-mobile-drawer", openDrawer);
    return () => window.removeEventListener("bf-open-mobile-drawer", openDrawer);
  }, []);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    alertsApi
      .list()
      .then((res) => {
        setAlerts(res.alerts || []);
      })
      .catch(() => {
        setAlerts([]);
      });
  }, [pathname]);

  // Keyboard shortcut for Cmd+K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setShowSearchModal((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Close popups on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close mobile drawer / alerts panel when route changes
  useEffect(() => {
    setShowMobileDrawer(false);
    setShowNotifMenu(false);
  }, [pathname]);

  // Escape closes any open overlay
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setShowNotifMenu(false);
      setShowUserMenu(false);
      setShowMobileDrawer(false);
      setShowSearchModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const unreadCount = alerts.length;

  // Clean page titles for header
  const getPageTitle = () => {
    const titles: [string, string][] = [
      ["/crm/dashboard", "Studio Today"],
      ["/crm/bookings/new", "New Counter Booking"],
      ["/crm/bookings", "Orders"],
      ["/crm/inventory", "Inventory"],
      ["/crm/operations/laundry", "Return & Care"],
      ["/crm/operations/pickup", "Pickup Desk"],
      ["/crm/operations/returns", "Return Counter"],
      ["/crm/operations/inspection", "Inspection"],
      ["/crm/operations/maintenance", "Alterations"],
      ["/crm/calendar", "Calendar"],
      ["/crm/customers", "Customers"],
      ["/crm/billing/cash-closing", "Cash Closing"],
      ["/crm/billing/expenses", "Expenses"],
      ["/crm/billing/deposits", "Deposit Register"],
      ["/crm/reports", "Reports"],
      ["/crm/staff", "Staff"],
      ["/crm/settings", "Settings"],
    ];
    return titles.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "Barnali Fashion";
  };

  // Role display label
  const getRoleLabel = (r?: Role | string) => {
    switch (r) {
      case "admin":
      case "owner":
        return "Admin (Owner)";
      case "staff":
      case "sales_staff":
        return "Counter Operator";
      default:
        return r || "Operator";
    }
  };

  // Search filter via live APIs
  const [filteredGarments, setFilteredGarments] = useState<GarmentDto[]>([]);
  const [filteredBookings, setFilteredBookings] = useState<BookingDto[]>([]);
  const [filteredCustomers, setFilteredCustomers] = useState<CustomerDto[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setFilteredGarments([]);
      setFilteredBookings([]);
      setFilteredCustomers([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const [gRes, bRes, cRes] = await Promise.all([
          garmentsApi.list({ q, limit: 5 }),
          bookingsApi.list({ q, limit: 5 }),
          customersApi.list(q),
        ]);
        setFilteredGarments(gRes.items || []);
        setFilteredBookings(bRes.items || []);
        setFilteredCustomers(cRes.items || []);
      } catch (err) {
        console.error("Search failed:", err);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  if (pathname === "/crm/login") return null;

  return (
    <>
      <header className="h-16 bg-chrome/95 backdrop-blur-xl border-b border-line px-3.5 md:px-6 flex items-center justify-between sticky top-0 z-30 select-none">
        {/* MOBILE (< 768px): menu, mark + page title, search, alerts */}
        <div className="flex md:hidden items-center justify-between w-full gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setShowMobileDrawer(true)}
              className="w-10 h-10 -ml-1.5 rounded-xl text-[#5B5566] hover:bg-[#F5F2F8] flex items-center justify-center shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link
              href="/crm/dashboard"
              aria-label="Barnali Fashion home"
              className="shrink-0"
            >
              <BrandMark variant="header" size="sm" />
            </Link>
            <h1 className="page-title text-[17px] text-ink truncate">{getPageTitle()}</h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle variant="icon" />
            <button
              onClick={() => setShowSearchModal(true)}
              className="w-10 h-10 rounded-full bg-surface hover:bg-subtle border border-line text-ink-soft flex items-center justify-center shadow-xs"
              aria-label="Search costumes, customers, orders"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowNotifMenu((v) => !v)}
              className="w-11 h-11 rounded-full bg-surface hover:bg-subtle border border-line text-ink-soft flex items-center justify-center relative shadow-xs"
              aria-label={`Alerts (${unreadCount})`}
              aria-expanded={showNotifMenu}
              aria-haspopup="dialog"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="num absolute -top-0.5 -right-0.5 min-w-4 text-center bg-[#E11D48] text-white text-[9px] font-bold px-1 py-px rounded-full leading-tight ring-2 ring-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* TABLET / DESKTOP (>= 768px) */}
        <div className="hidden md:flex items-center justify-between w-full gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              onClick={() => setShowMobileDrawer(true)}
              className="lg:hidden w-10 h-10 rounded-xl text-[#5B5566] hover:bg-[#F5F2F8] flex items-center justify-center border border-[#E8E2F0] bg-white/90 shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="page-title text-xl text-ink hidden lg:block shrink-0">{getPageTitle()}</h1>
            <span className="hidden lg:block h-5 w-px bg-line shrink-0" />
            <button
              onClick={() => setShowSearchModal(true)}
              className="flex items-center justify-between bg-surface hover:bg-subtle border border-line text-xs text-ink-soft px-4 min-h-10 rounded-full w-64 lg:w-96 shadow-xs transition-all"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Search className="w-4 h-4 text-mute shrink-0" />
                <span className="truncate">Search Costume ID, Client, Order...</span>
              </span>
              <kbd className="num bg-subtle text-[10px] text-ink-soft font-semibold px-2 py-0.5 rounded-full border border-line ml-2 shrink-0">⌘K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle variant="icon" />
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifMenu((v) => !v)}
                aria-haspopup="dialog"
                className="w-10 h-10 text-ink-soft hover:text-ink bg-surface hover:bg-subtle border border-line rounded-full flex items-center justify-center relative shadow-xs transition-all"
                aria-label={`Alerts (${alerts.length})`}
                aria-expanded={showNotifMenu}
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span className="num absolute -top-0.5 -right-0.5 min-w-4 text-center bg-[#E11D48] text-white text-[9px] font-bold px-1 py-px rounded-full leading-tight ring-2 ring-white">
                    {alerts.length > 9 ? "9+" : alerts.length}
                  </span>
                )}
              </button>
            </div>

            {/* studio / user badge */}
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setShowUserMenu(!showUserMenu)}
                className="flex items-center gap-2.5 p-1 pr-3 bg-surface hover:bg-subtle border border-line rounded-lg min-h-10"
                aria-label="Account menu"
                aria-expanded={showUserMenu}
              >
                <BrandMark variant="header" size="sm" />
                <div className="text-left hidden lg:block">
                  <div className="text-xs font-semibold text-ink leading-none">{user?.name || "Barnali User"}</div>
                  <div className="text-[10px] text-mute font-medium mt-1 leading-none">{getRoleLabel(user?.role)}</div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-mute" />
              </button>

              {showUserMenu && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-line rounded-xl shadow-[0_12px_32px_rgba(60,40,20,0.16)] p-2 z-50 text-xs animate-in fade-in slide-in-from-top-1 space-y-2">
                  <div className="p-3 bg-ivory rounded-lg border border-line-soft">
                    <div className="font-semibold text-ink text-sm">{user?.name || "Barnali User"}</div>
                    <div className="num text-[10px] text-mute mt-0.5">@{user?.username} · {user?.role}</div>
                  </div>
                  <div className="pt-1 border-t border-line-soft space-y-1">
                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-1.5 px-2.5 min-h-10 rounded-lg text-rose-700 hover:bg-rose-50 font-medium"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Log out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ========================================================= */}
      {/* ALERTS PANEL (bell, mobile + desktop)                     */}
      {/* ========================================================= */}
      {showNotifMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowNotifMenu(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-label="Operational alerts"
            className="fixed z-50 left-3 right-3 top-[4.25rem] md:left-auto md:right-6 md:w-96 bg-white border border-line rounded-xl shadow-[0_12px_32px_rgba(60,40,20,0.16)] text-xs animate-in fade-in slide-in-from-top-1 overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-line-soft flex items-center justify-between gap-2 bg-ivory">
              <div className="min-w-0">
                <span className="section-title text-[15px]">Operational alerts</span>
                <p className="text-[11px] text-mute mt-0.5">Pickups, returns, refunds &amp; care</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="num text-[11px] bg-rose-50 text-rose-800 border border-rose-200 px-2 py-0.5 rounded-full font-semibold">
                  {alerts.length} due
                </span>
                <button
                  type="button"
                  onClick={() => setShowNotifMenu(false)}
                  aria-label="Close alerts"
                  className="w-10 h-10 -mr-2 flex items-center justify-center text-mute hover:text-ink rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-[60vh] md:max-h-80 overflow-y-auto divide-y divide-line-soft">
              {alerts.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="section-title text-sm">All caught up</p>
                  <p className="text-[11px] text-mute mt-1">No pickups, returns or refunds need attention right now.</p>
                </div>
              ) : (
                alerts.map((a, idx) => (
                  <button
                    key={`${a.type}-${a.refId}-${idx}`}
                    type="button"
                    onClick={() => {
                      setShowNotifMenu(false);
                      if (a.type === "CARE_OVERDUE") router.push("/crm/operations/laundry");
                      else router.push(`/crm/bookings?orderId=${a.refId}`);
                    }}
                    className="w-full text-left p-3.5 min-h-11 hover:bg-ivory active:bg-ivory cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5">
                      {a.type.includes("OVERDUE") ? (
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-ink">{a.title}</div>
                        <p className="text-ink-soft text-[11px] mt-0.5 leading-snug">{a.message}</p>
                        {a.date && <span className="num text-[10px] text-mute mt-1 block">{a.date}</span>}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>

            <Link
              href="/crm/dashboard"
              onClick={() => setShowNotifMenu(false)}
              className="flex items-center justify-center min-h-11 border-t border-line-soft text-[11px] font-semibold text-plum hover:bg-ivory"
            >
              Open dashboard
            </Link>
          </div>
        </>
      )}

      {/* ========================================================= */}
      {/* MOBILE & TABLET SLIDE-OVER NAVIGATION DRAWER (< 1024px)   */}
      {/* ========================================================= */}
      {showMobileDrawer && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            onClick={() => setShowMobileDrawer(false)}
            className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs transition-opacity animate-in fade-in"
          />

          {/* Slide-over Drawer Content */}
          <div className="relative bg-chrome backdrop-blur-xl border-r border-line w-4/5 max-w-xs h-full shadow-2xl flex flex-col justify-between p-4 z-10 animate-in slide-in-from-left duration-200 overflow-y-auto">
            <div className="space-y-3">
              {/* Drawer Header */}
              <div className="flex items-center justify-between pb-3 border-b border-line-soft">
                <div className="flex items-center gap-2.5">
                  <BrandMark variant="sidebar" size="sm" />
                  <div>
                    <div className="font-display font-semibold tracking-wide text-ink text-[15px] leading-tight">
                      BARNALI FASHION
                    </div>
                    <div className="text-[10px] text-mute leading-tight mt-0.5">
                      Rental Studio · Bargarh
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setShowMobileDrawer(false)}
                  className="w-10 h-10 flex items-center justify-center text-mute hover:text-ink rounded-lg"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Primary CTA */}
              <Link
                href="/crm/bookings/new"
                onClick={() => setShowMobileDrawer(false)}
                className="btn-primary w-full flex items-center justify-center gap-2 py-2.5 px-3 text-xs rounded-xl"
              >
                <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
                <span>Create New Booking</span>
              </Link>

              {/* Navigation Links — Full Parity with Desktop Sidebar */}
              {[
                {
                  group: "Operations",
                  items: [
                    { label: "Dashboard", href: "/crm/dashboard", icon: LayoutDashboard },
                    { label: "Orders", href: "/crm/bookings", icon: ClipboardList },
                    { label: "Calendar", href: "/crm/calendar", icon: CalendarDays },
                    { label: "Care & Laundry", href: "/crm/operations/laundry", icon: Sparkles },
                  ],
                },
                {
                  group: "Client Book",
                  items: [
                    { label: "Customer Directory", href: "/crm/customers", icon: UsersIcon },
                  ],
                },
                {
                  group: "Inventory & Ledger",
                  items: [
                    { label: "Costumes & Rack", href: "/crm/inventory", icon: Shirt },
                  ],
                },
                ...(isAdmin
                  ? [
                      {
                        group: "Admin & Financials",
                        items: [
                          { label: "Daily Cash Closing", href: "/crm/billing/cash-closing", icon: Coins },
                          { label: "Shop Expenses", href: "/crm/billing/expenses", icon: IndianRupee },
                          { label: "Deposit Register", href: "/crm/billing/deposits", icon: Receipt },
                          { label: "Financial Reports", href: "/crm/reports", icon: BarChart3 },
                          { label: "Staff Accounts", href: "/crm/staff", icon: Shield },
                          { label: "Store Settings", href: "/crm/settings", icon: Settings },
                        ],
                      },
                    ]
                  : []),
              ].map((section) => (
                <div key={section.group} className="space-y-1 text-xs">
                  <div className="px-2 pt-1 pb-0.5 eyebrow-mute">{section.group}</div>
                  {section.items.map((item) => {
                    const isActive =
                      pathname === item.href ||
                      (item.href !== "/crm/dashboard" && pathname.startsWith(item.href));
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setShowMobileDrawer(false)}
                        className={`flex items-center gap-3 px-3 min-h-10 rounded-full font-medium transition-colors ${
                          isActive
                            ? "bg-accent-soft text-accent font-semibold border border-accent-border [html[data-theme='dark']_&]:bg-gradient-to-r [html[data-theme='dark']_&]:from-[#F0A66B] [html[data-theme='dark']_&]:to-[#D97B3E] [html[data-theme='dark']_&]:text-[#140D09] [html[data-theme='dark']_&]:border-transparent"
                            : "text-ink-soft hover:bg-subtle hover:text-ink"
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-current" : "text-mute"}`} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ))}

              {/* Active User + Theme Switcher */}
              <div className="pt-2 border-t border-line-soft space-y-2">
                <ThemeToggle variant="pill" />
                {user ? (
                  <div className="p-2.5 bg-subtle rounded-xl border border-line flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-ink truncate">{user.name}</div>
                      <div className="text-[10px] text-mute num capitalize truncate">
                        {user.role} · @{user.username}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setShowMobileDrawer(false);
                        logout();
                      }}
                      className="btn-danger px-2.5 py-1 text-xs rounded-lg shrink-0"
                    >
                      Sign Out
                    </button>
                  </div>
                ) : (
                  <Link
                    href="/crm/login"
                    onClick={() => setShowMobileDrawer(false)}
                    className="btn-primary block text-center py-2 rounded-lg text-xs"
                  >
                    Staff Login
                  </Link>
                )}
              </div>
            </div>

            {/* Drawer Footer: Studio Address */}
            <div className="pt-3 mt-3 border-t border-line-soft space-y-2 text-xs shrink-0">
              <div className="p-2.5 bg-subtle rounded-xl border border-line text-[11px] text-ink-soft leading-snug">
                <div className="font-semibold text-ink flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-accent" />
                  <span>Bargarh Studio</span>
                </div>
                <div className="text-[10px] text-mute mt-0.5">LIC Office Rd, Bargarh</div>
                <div className="text-[10px] text-mute num mt-0.5">+91 7978256488</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* FAST OPERATOR SEARCH MODAL (CMD+K / SEARCH ICON)          */}
      {/* ========================================================= */}
      {showSearchModal && (
        <div className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs flex items-start justify-center pt-3 md:pt-20 px-3 z-50 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-line w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-3.5 border-b border-line-soft flex items-center gap-2.5">
              <Search className="w-4 h-4 text-stone-400 shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Search Costume ID (LF-001, SH-001), Client, Phone, Order..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs md:text-sm text-stone-900 focus:outline-hidden placeholder:text-stone-400 bg-transparent"
              />
              <button
                onClick={() => setShowSearchModal(false)}
                className="w-10 h-10 flex items-center justify-center text-stone-400 hover:text-stone-600 rounded-lg"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[70vh] md:max-h-96 overflow-y-auto p-3 space-y-3 text-xs">
              {searchQuery.trim() === "" ? (
                <div className="text-center py-6 text-stone-400">
                  <p className="section-title text-base">Quick shop search</p>
                  <p className="text-[11px] text-stone-400 mt-1">
                    Enter Costume ID (`LF-001`), customer mobile number, or booking code.
                  </p>
                </div>
              ) : (
                <>
                  {filteredGarments.length > 0 && (
                    <div>
                      <div className="font-semibold eyebrow-mute mb-1.5 flex items-center gap-1.5">
                        <Shirt className="w-3 h-3 text-plum" />
                        <span>Costumes ({filteredGarments.length})</span>
                      </div>
                      <div className="space-y-1">
                        {filteredGarments.map((g) => (
                          <button
                            type="button"
                            key={g.id}
                            onClick={() => {
                              setShowSearchModal(false);
                              router.push(`/crm/inventory?sku=${g.id}`);
                            }}
                            className="w-full text-left p-2.5 min-h-11 hover:bg-stone-50 rounded-xl cursor-pointer flex items-center justify-between gap-2 border border-line-soft"
                          >
                            <div>
                              <span className="font-mono font-bold text-plum mr-2">
                                {g.id}
                              </span>
                              <span className="font-medium text-stone-900">{g.name}</span>
                              <span className="text-stone-400 text-[11px] ml-1.5">
                                · Rack: {g.rack || "Unassigned"}
                              </span>
                            </div>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700">
                              {g.status}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {filteredBookings.length > 0 && (
                    <div>
                      <div className="font-semibold eyebrow-mute mb-1.5 flex items-center gap-1.5">
                        <ClipboardList className="w-3 h-3 text-amber-600" />
                        <span>Bookings ({filteredBookings.length})</span>
                      </div>
                      <div className="space-y-1">
                        {filteredBookings.map((b) => (
                          <button
                            type="button"
                            key={b.id}
                            onClick={() => {
                              setShowSearchModal(false);
                              router.push(`/crm/bookings?orderId=${b.id}`);
                            }}
                            className="w-full text-left p-2.5 min-h-11 hover:bg-stone-50 rounded-xl cursor-pointer flex items-center justify-between gap-2 border border-line-soft"
                          >
                            <div>
                              <span className="font-mono font-bold text-stone-900 mr-2">
                                {b.id}
                              </span>
                              <span className="font-medium text-stone-800">{b.customer?.name}</span>
                              <span className="text-stone-400 text-[11px] ml-1.5 font-mono">
                                {b.customer?.phone}
                              </span>
                            </div>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300">
                              {b.status}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {filteredCustomers.length > 0 && (
                    <div>
                      <div className="font-semibold eyebrow-mute mb-1.5 flex items-center gap-1.5">
                        <UsersIcon className="w-3 h-3 text-blue-600" />
                        <span>Customers ({filteredCustomers.length})</span>
                      </div>
                      <div className="space-y-1">
                        {filteredCustomers.map((c) => (
                          <button
                            type="button"
                            key={c.id}
                            onClick={() => {
                              setShowSearchModal(false);
                              router.push(`/crm/customers?id=${c.id}`);
                            }}
                            className="w-full text-left p-2.5 min-h-11 hover:bg-stone-50 rounded-xl cursor-pointer flex items-center justify-between gap-2 border border-line-soft"
                          >
                            <div>
                              <span className="font-semibold text-stone-900 mr-2">{c.name}</span>
                              <span className="text-stone-400 text-[11px] font-mono">
                                {c.phone} · {c.city || "Bargarh"}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-stone-600 bg-stone-100 px-1.5 py-0.5 rounded border border-stone-200">
                              {c.id}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {filteredGarments.length === 0 &&
                    filteredBookings.length === 0 &&
                    filteredCustomers.length === 0 && (
                      <div className="text-center py-6 text-stone-400">
                        Nothing matches &ldquo;{searchQuery}&rdquo;. Try a costume code (LF-001), a 10-digit mobile number or a booking code.
                      </div>
                    )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
