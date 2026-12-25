"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  Shirt,
  Users,
  ClipboardList,
  Sparkles,
  ShieldCheck,
  User,
  LogOut,
  IndianRupee,
  Receipt,
  BarChart3,
  Settings,
  Shield,
  Coins,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  FileClock,
  X,
  ArrowRight,
} from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark";
import { cn, formatINR } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useSidebar } from "@/context/SidebarContext";
import { alertsApi } from "@/lib/api";

const OPERATIONS_NAV = [
  { label: "Dashboard", href: "/crm/dashboard", icon: LayoutDashboard, color: "text-[#E11D48] bg-[#FFE4E6] [html[data-theme='dark']_&]:bg-[#2563EB]/16 [html[data-theme='dark']_&]:text-[#60A5FA]" },
  { label: "Orders", href: "/crm/bookings", icon: ClipboardList, color: "text-[#4F46E5] bg-[#E0E7FF] [html[data-theme='dark']_&]:bg-[#6366F1]/16 [html[data-theme='dark']_&]:text-[#A5B4FC]" },
  { label: "Drafts", href: "/crm/drafts", icon: FileClock, color: "text-[#7C3AED] bg-[#EDE9FE] [html[data-theme='dark']_&]:bg-[#06B6D4]/16 [html[data-theme='dark']_&]:text-[#22D3EE]" },
  { label: "Calendar", href: "/crm/calendar", icon: CalendarDays, color: "text-[#D97706] bg-[#FEF3C7] [html[data-theme='dark']_&]:bg-[#0EA5E9]/16 [html[data-theme='dark']_&]:text-[#38BDF8]" },
  { label: "Care & Laundry", href: "/crm/operations/laundry", icon: Sparkles, color: "text-[#0284C7] bg-[#E0F2FE] [html[data-theme='dark']_&]:bg-[#8B5CF6]/16 [html[data-theme='dark']_&]:text-[#C084FC]" },
];

const CLIENT_NAV = [
  { label: "Customer Directory", href: "/crm/customers", icon: Users, color: "text-[#7C3AED] bg-[#EDE9FE] [html[data-theme='dark']_&]:bg-[#06B6D4]/16 [html[data-theme='dark']_&]:text-[#22D3EE]" },
];

const INVENTORY_NAV = [
  { label: "Costumes & Rack", href: "/crm/inventory", icon: Shirt, color: "text-[#059669] bg-[#D1FAE5] [html[data-theme='dark']_&]:bg-[#3B82F6]/16 [html[data-theme='dark']_&]:text-[#60A5FA]" },
];

const ADMIN_NAV = [
  { label: "Daily Cash Closing", href: "/crm/billing/cash-closing", icon: Coins, color: "text-[#D97706] bg-[#FEF3C7] [html[data-theme='dark']_&]:bg-[#F59E0B]/16 [html[data-theme='dark']_&]:text-[#FBBF24]" },
  { label: "Shop Expenses", href: "/crm/billing/expenses", icon: IndianRupee, color: "text-[#EA580C] bg-[#FFEDD5] [html[data-theme='dark']_&]:bg-[#F97316]/16 [html[data-theme='dark']_&]:text-[#FB923C]" },
  { label: "Deposit Register", href: "/crm/billing/deposits", icon: Receipt, color: "text-[#059669] bg-[#D1FAE5] [html[data-theme='dark']_&]:bg-[#6366F1]/16 [html[data-theme='dark']_&]:text-[#A5B4FC]" },
  { label: "Financial Reports", href: "/crm/reports", icon: BarChart3, color: "text-[#4F46E5] bg-[#E0E7FF] [html[data-theme='dark']_&]:bg-[#0EA5E9]/16 [html[data-theme='dark']_&]:text-[#38BDF8]" },
  { label: "Staff Accounts", href: "/crm/staff", icon: Shield, color: "text-[#E11D48] bg-[#FFE4E6] [html[data-theme='dark']_&]:bg-[#8B5CF6]/16 [html[data-theme='dark']_&]:text-[#C084FC]" },
  { label: "Store Settings", href: "/crm/settings", icon: Settings, color: "text-[#0284C7] bg-[#E0F2FE] [html[data-theme='dark']_&]:bg-white/10 [html[data-theme='dark']_&]:text-[#94A3B8]" },
];

function NavLink({
  href,
  label,
  icon: Icon,
  color,
  active,
  badge,
  isCollapsed,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  color: string;
  active: boolean;
  badge?: number;
  isCollapsed: boolean;
}) {
  const tooltipText = badge !== undefined && badge > 0 ? `${label} (${badge})` : label;

  if (isCollapsed) {
    return (
      <div className="flex items-center justify-center my-1 w-full min-w-0">
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          aria-label={label}
          title={tooltipText}
          className={cn(
            "w-11 h-11 rounded-xl flex items-center justify-center transition-all relative shrink-0",
            active
              ? "bg-[#EBF2FF] text-[#0B5CFF] shadow-xs border border-[#BFDBFE] scale-105 [html[data-theme='dark']_&]:bg-none [html[data-theme='dark']_&]:bg-accent-soft [html[data-theme='dark']_&]:text-accent [html[data-theme='dark']_&]:border-accent-border"
              : "text-ink-soft hover:bg-subtle hover:text-ink hover:scale-105"
          )}
        >
          <span
            className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center transition-transform",
              active ? "bg-accent text-accent-fg shadow-xs" : color
            )}
          >
            <Icon strokeWidth={active ? 2.2 : 2} className="w-4 h-4" />
          </span>

          {/* Badge counter pinned strictly inside the 44px container */}
          {badge !== undefined && badge > 0 && (
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#E11D48] text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white shadow-xs">
              {badge > 9 ? "9+" : badge}
            </span>
          )}
        </Link>
      </div>
    );
  }

  // Expanded mode
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={tooltipText}
      className={cn(
        "group relative flex items-center justify-between min-h-9 py-1 px-2.5 rounded-full text-[13px] transition-all w-full min-w-0",
        active
          ? "pl-3.5 bg-[#EBF2FF] text-[#0B5CFF] font-semibold shadow-[0_2px_10px_-2px_rgba(11,92,255,0.14)] border border-[#BFDBFE] before:content-[''] before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-1 before:rounded-full before:bg-[#0B5CFF] [html[data-theme='dark']_&]:bg-none [html[data-theme='dark']_&]:bg-[#1E3A68]/75 [html[data-theme='dark']_&]:text-white [html[data-theme='dark']_&]:border-[#3B82F6]/60 [html[data-theme='dark']_&]:shadow-none [html[data-theme='dark']_&]:before:from-[#3B82F6] [html[data-theme='dark']_&]:before:to-[#38BDF8]"
          : "text-ink-soft font-medium hover:bg-subtle hover:text-ink"
      )}
    >
      <span className="flex items-center gap-2.5 min-w-0 truncate">
        <span className={cn("w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-transform group-hover:scale-105", active ? "bg-[#0B5CFF] text-white shadow-[0_2px_6px_rgba(11,92,255,0.28)] [html[data-theme='dark']_&]:bg-none [html[data-theme='dark']_&]:bg-[#2563EB]/25 [html[data-theme='dark']_&]:text-[#60A5FA] [html[data-theme='dark']_&]:shadow-none" : color)}>
          <Icon strokeWidth={2} className="w-3.5 h-3.5" />
        </span>
        <span className="truncate">{label}</span>
      </span>
      {badge !== undefined && (
        <span
          className={cn(
            "num text-[10px] font-bold px-2 min-w-5 text-center py-0.5 rounded-full border shrink-0",
            active ? "bg-accent text-accent-fg border-accent [html[data-theme='dark']_&]:bg-white/20 [html[data-theme='dark']_&]:text-white [html[data-theme='dark']_&]:border-white/25" : "btn-danger"
          )}
        >
          {badge}
        </span>
      )}
    </Link>
  );
}

export function CrmSidebar() {
  const pathname = usePathname();
  const { user, isAdmin, logout } = useAuth();
  const { isCollapsed, toggleSidebar, bookingSelection } = useSidebar();
  const [alertCount, setAlertCount] = useState<number>(0);

  useEffect(() => {
    alertsApi
      .list()
      .then((res) => setAlertCount(res.alerts?.length || 0))
      .catch(() => setAlertCount(0));
  }, [pathname]);

  if (pathname === "/crm/login") return null;

  const isActive = (href: string) => pathname === href || (href !== "/crm/dashboard" && pathname.startsWith(href));

  return (
    <aside
      className={cn(
        "hidden lg:flex fixed top-0 bottom-0 left-0 h-dvh bg-chrome backdrop-blur-md border-r border-line flex-col justify-between z-30 select-none overflow-x-hidden min-w-0 transition-[width] duration-200 ease-in-out w-(--sidebar-w)"
      )}
    >
      {/* 1. BRAND HEADER BLOCK */}
      <div
        className={cn(
          "h-16 border-b border-line flex items-center shrink-0 min-w-0 w-full",
          isCollapsed ? "px-2 justify-center" : "px-3.5 justify-between"
        )}
      >
        {isCollapsed ? (
          <Link
            href="/crm/dashboard"
            aria-label="Barnali Fashion Dashboard"
            title="Barnali Fashion Dashboard"
            className="group flex items-center justify-center"
          >
            <BrandMark variant="sidebar" size="md" className="group-hover:scale-105 transition-transform" />
          </Link>
        ) : (
          <>
            <Link href="/crm/dashboard" className="flex items-center gap-2.5 min-w-0 group">
              <BrandMark variant="sidebar" size="sm" className="group-hover:scale-105 transition-transform" />
              <div className="min-w-0">
                <img
                  src="/brand/barnali-wordmark.png"
                  alt="Barnali Fashion"
                  className="h-4 w-auto max-w-[138px] object-contain block [html[data-theme='dark']_&]:brightness-0 [html[data-theme='dark']_&]:invert"
                />
                <div className="mt-1 text-[9px] font-bold tracking-wider text-mute leading-none uppercase">
                  BOUTIQUE CRM
                </div>
              </div>
            </Link>

            <button
              type="button"
              onClick={toggleSidebar}
              title="Collapse Sidebar (Ctrl+B)"
              aria-label="Collapse Sidebar"
              className="w-8 h-8 rounded-lg text-ink-soft hover:text-ink hover:bg-subtle border border-transparent hover:border-line flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      {/* 2. DEDICATED EXPAND TOGGLE IN COLLAPSED MODE */}
      {isCollapsed && (
        <div className="pt-2 px-2 flex justify-center shrink-0 w-full min-w-0">
          <button
            type="button"
            onClick={toggleSidebar}
            title="Expand Sidebar (Ctrl+B)"
            aria-label="Expand Sidebar"
            className="w-11 h-9 rounded-xl text-ink-soft hover:text-ink bg-subtle/80 hover:bg-subtle border border-line flex items-center justify-center shadow-2xs transition-all cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3. PROMINENT QUICK-ACTION (+ NEW BOOKING) */}
      <div className={cn("shrink-0 min-w-0 w-full", isCollapsed ? "pt-2 pb-1 px-2 flex justify-center" : "pt-3 pb-1.5 px-3")}>
        {isCollapsed ? (
          <Link
            href="/crm/bookings/new"
            aria-label="Create New Booking"
            title="Create New Booking"
            className="btn-primary w-11 h-11 rounded-2xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all shrink-0"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </Link>
        ) : (
          <Link
            href="/crm/bookings/new"
            title="Create New Booking"
            className="btn-primary w-full flex items-center justify-center gap-2 py-2.5 px-3 text-xs rounded-xl active:scale-[0.99] transition-all min-w-0 truncate"
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            <span className="truncate">Create New Booking</span>
          </Link>
        )}
      </div>

      {/* 4. NAVIGATION LINKS (Strictly overflow-x-hidden) */}
      <nav
        className={cn(
          "flex-1 min-h-0 overflow-y-auto overflow-x-hidden min-w-0 w-full py-1.5",
          isCollapsed ? "px-2 space-y-2" : "px-3 space-y-2.5"
        )}
        aria-label="Main"
      >
        {/* OPERATIONS */}
        <div className="space-y-0.5 min-w-0 w-full">
          {!isCollapsed && (
            <div className="text-[10px] font-bold tracking-wider uppercase px-3 pb-1 text-mute truncate">
              OPERATIONS
            </div>
          )}
          {OPERATIONS_NAV.map((item) => {
            if (item.href === "/crm/calendar" && bookingSelection) {
              if (isCollapsed) {
                return (
                  <button
                    key="selected-outfits-rail"
                    type="button"
                    onClick={bookingSelection.onNext}
                    title={`Selected Outfits (${bookingSelection.items.length}) · Next: Client`}
                    className="w-11 h-11 mx-auto rounded-2xl bg-accent-soft text-accent border border-accent-border flex flex-col items-center justify-center text-[10px] font-bold cursor-pointer hover:bg-accent hover:text-accent-fg transition-colors"
                  >
                    <Shirt className="w-4 h-4" />
                    <span className="num leading-none mt-0.5">{bookingSelection.items.length}</span>
                  </button>
                );
              }
              return (
                <div
                  key="selected-outfits-slot"
                  className="my-1.5 p-2.5 rounded-xl bg-surface border border-line shadow-2xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-ink">Selected Outfits</span>
                    <span className="num text-[10px] font-bold bg-accent-soft text-accent px-1.5 py-0.5 rounded-full">
                      {bookingSelection.items.length}
                    </span>
                  </div>

                  {bookingSelection.items.length === 0 ? (
                    <p className="text-[11px] text-mute py-1">Tap cards to select outfits</p>
                  ) : (
                    <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                      {bookingSelection.items.map((o) => (
                        <div
                          key={o.id}
                          className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-md bg-subtle border border-line text-[11px]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-ink truncate">{o.name}</div>
                            <div className="num text-[10px] text-mute">{o.sku} · {formatINR(o.rentalPrice)}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => bookingSelection.onRemove(o.id)}
                            aria-label={`Remove ${o.name}`}
                            className="p-0.5 text-mute hover:text-rose-600 cursor-pointer shrink-0"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-1.5 border-t border-line-soft space-y-0.5 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-ink-soft">Base Rent</span>
                      <span className="num font-bold text-ink">{formatINR(bookingSelection.baseRent)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-soft">Refundable Dep</span>
                      <span className="num font-semibold text-ink-soft">{formatINR(bookingSelection.baseDeposit)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={bookingSelection.onNext}
                    className="w-full py-1.5 px-2.5 bg-accent hover:bg-accent-hover text-accent-fg font-semibold rounded-lg text-[11px] transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>Next: Client</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              );
            }
            return (
              <NavLink
                key={item.href}
                {...item}
                active={isActive(item.href)}
                badge={item.href === "/crm/dashboard" && alertCount > 0 ? alertCount : undefined}
                isCollapsed={isCollapsed}
              />
            );
          })}
        </div>

        {/* CLIENT BOOK */}
        <div
          className={cn(
            "space-y-0.5 min-w-0 w-full",
            isCollapsed ? "pt-1 border-t border-line-soft" : "pt-2 border-t border-line-soft"
          )}
        >
          {!isCollapsed && (
            <div className="text-[10px] font-bold tracking-wider uppercase px-3 pb-1 text-mute truncate">
              CLIENT BOOK
            </div>
          )}
          {CLIENT_NAV.map((item) => (
            <NavLink key={item.href} {...item} active={isActive(item.href)} isCollapsed={isCollapsed} />
          ))}
        </div>

        {/* INVENTORY & LEDGER */}
        <div
          className={cn(
            "space-y-0.5 min-w-0 w-full",
            isCollapsed ? "pt-1 border-t border-line-soft" : "pt-2 border-t border-line-soft"
          )}
        >
          {!isCollapsed && (
            <div className="text-[10px] font-bold tracking-wider uppercase px-3 pb-1 text-mute truncate">
              INVENTORY &amp; LEDGER
            </div>
          )}
          {INVENTORY_NAV.map((item) => (
            <NavLink key={item.href} {...item} active={isActive(item.href)} isCollapsed={isCollapsed} />
          ))}
        </div>

        {/* ADMIN & FINANCIALS */}
        {isAdmin && (
          <div
            className={cn(
              "space-y-0.5 min-w-0 w-full",
              isCollapsed ? "pt-1 border-t border-line-soft" : "pt-2 border-t border-line-soft"
            )}
          >
            {!isCollapsed && (
              <div className="text-[10px] font-bold tracking-wider uppercase px-3 pb-1 text-mute truncate">
                ADMIN &amp; FINANCIALS
              </div>
            )}
            {ADMIN_NAV.map((item) => (
              <NavLink key={item.href} {...item} active={pathname.startsWith(item.href)} isCollapsed={isCollapsed} />
            ))}
          </div>
        )}
      </nav>

      {/* 5. ACCOUNT + STUDIO FOOTER */}
      <div
        className={cn(
          "border-t border-line bg-chrome shrink-0 min-w-0 w-full overflow-hidden",
          isCollapsed ? "p-2 space-y-2 flex flex-col items-center" : "p-3 space-y-2"
        )}
      >
        {user ? (
          isCollapsed ? (
            <div className="flex flex-col items-center gap-2 w-full min-w-0">
              {/* User Avatar with title */}
              <div
                title={`${user.name} (${user.role} · @${user.username})`}
                className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center shadow-2xs font-bold text-white text-xs cursor-default shrink-0",
                  isAdmin ? "bg-accent text-accent-fg" : "bg-subtle text-ink-soft border border-line"
                )}
              >
                {isAdmin ? <ShieldCheck className="w-5 h-5" /> : <User className="w-5 h-5" />}
              </div>

              {/* Logout button */}
              <button
                type="button"
                onClick={logout}
                title="Log out of CRM"
                aria-label="Log out"
                className="w-9 h-9 flex items-center justify-center text-mute hover:text-[#E11D48] hover:bg-[#FFE4E6] rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="p-2.5 bg-surface rounded-xl border border-line shadow-2xs flex items-center justify-between gap-3 min-w-0 w-full">
              <div className="flex items-center gap-2.5 min-w-0 truncate">
                <div
                  className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-2xs",
                    isAdmin ? "bg-accent text-accent-fg" : "bg-subtle text-ink-soft border border-line"
                  )}
                >
                  {isAdmin ? <ShieldCheck className="w-4 h-4" /> : <User className="w-4 h-4" />}
                </div>
                <div className="min-w-0 truncate">
                  <div className="text-xs font-semibold text-ink truncate leading-tight">{user.name}</div>
                  <div className="num text-[10px] text-ink-soft capitalize leading-tight mt-0.5 truncate">
                    {user.role} · @{user.username}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                title="Log out of CRM"
                aria-label="Log out"
                className="w-8 h-8 flex items-center justify-center text-mute hover:text-accent hover:bg-accent-soft rounded-lg shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )
        ) : (
          <Link
            href="/crm/login"
            className={cn(
              "btn-primary flex items-center justify-center transition-all",
              isCollapsed ? "w-10 h-10 rounded-xl text-xs mx-auto" : "w-full min-h-10 rounded-full text-xs"
            )}
            title="Staff Login"
          >
            {isCollapsed ? <User className="w-4 h-4" /> : "Staff Login"}
          </Link>
        )}

        {!isCollapsed && (
          <div className="px-3 py-1.5 bg-subtle rounded-lg text-[10.5px] text-ink-soft border border-line flex items-center justify-between min-w-0">
            <span className="truncate">LIC Office Rd, Bargarh</span>
            <span className="shrink-0 ml-2 text-mute">Bargarh, Odisha</span>
          </div>
        )}
      </div>
    </aside>
  );
}
