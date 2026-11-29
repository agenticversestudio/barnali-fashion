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
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useSidebar } from "@/context/SidebarContext";
import { alertsApi } from "@/lib/api";

const OPERATIONS_NAV = [
  { label: "Dashboard", href: "/erp/dashboard", icon: LayoutDashboard, color: "text-[#E11D48] bg-[#FFE4E6]" },
  { label: "Orders", href: "/erp/bookings", icon: ClipboardList, color: "text-[#4F46E5] bg-[#E0E7FF]" },
  { label: "Calendar", href: "/erp/calendar", icon: CalendarDays, color: "text-[#D97706] bg-[#FEF3C7]" },
  { label: "Care & Laundry", href: "/erp/operations/laundry", icon: Sparkles, color: "text-[#0284C7] bg-[#E0F2FE]" },
];

const CLIENT_NAV = [
  { label: "Customer Directory", href: "/erp/customers", icon: Users, color: "text-[#7C3AED] bg-[#EDE9FE]" },
];

const INVENTORY_NAV = [
  { label: "Costumes & Rack", href: "/erp/inventory", icon: Shirt, color: "text-[#059669] bg-[#D1FAE5]" },
];

const ADMIN_NAV = [
  { label: "Daily Cash Closing", href: "/erp/billing/cash-closing", icon: Coins, color: "text-[#D97706] bg-[#FEF3C7]" },
  { label: "Shop Expenses", href: "/erp/billing/expenses", icon: IndianRupee, color: "text-[#EA580C] bg-[#FFEDD5]" },
  { label: "Deposit Register", href: "/erp/billing/deposits", icon: Receipt, color: "text-[#059669] bg-[#D1FAE5]" },
  { label: "Financial Reports", href: "/erp/reports", icon: BarChart3, color: "text-[#4F46E5] bg-[#E0E7FF]" },
  { label: "Staff Accounts", href: "/erp/staff", icon: Shield, color: "text-[#E11D48] bg-[#FFE4E6]" },
  { label: "Store Settings", href: "/erp/settings", icon: Settings, color: "text-[#0284C7] bg-[#E0F2FE]" },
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
              ? "bg-gradient-to-br from-[#FFF1F2] to-[#FCE7F3] text-[#9F1239] shadow-2xs ring-1.5 ring-[#BE123C]/35 scale-105"
              : "text-[#5B5566] hover:bg-[#F5F2F8] hover:text-[#18141E] hover:scale-105"
          )}
        >
          <span
            className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center transition-transform",
              active ? "bg-[#BE123C] text-white shadow-xs" : color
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
        "group relative flex items-center justify-between min-h-10 px-2.5 rounded-xl text-[13px] transition-all w-full min-w-0",
        active
          ? "bg-gradient-to-r from-[#FFF1F2] via-[#FCE7F3] to-[#F3E8FF] text-[#9F1239] font-semibold shadow-2xs border border-[#FECDD3]/60"
          : "text-[#5B5566] font-medium hover:bg-[#F5F2F8] hover:text-[#18141E]"
      )}
    >
      <span className="flex items-center gap-2.5 min-w-0 truncate">
        <span className={cn("w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:scale-105", color)}>
          <Icon strokeWidth={2} className="w-3.5 h-3.5" />
        </span>
        <span className="truncate">{label}</span>
      </span>
      {badge !== undefined && (
        <span
          className={cn(
            "num text-[10px] font-bold px-2 min-w-5 text-center py-0.5 rounded-full border shrink-0",
            active ? "bg-[#BE123C] text-white border-[#BE123C]" : "bg-[#FFE4E6] text-[#E11D48] border-[#FECDD3]"
          )}
        >
          {badge}
        </span>
      )}
    </Link>
  );
}

export function ErpSidebar() {
  const pathname = usePathname();
  const { user, isAdmin, logout } = useAuth();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const [alertCount, setAlertCount] = useState<number>(0);

  useEffect(() => {
    alertsApi
      .list()
      .then((res) => setAlertCount(res.alerts?.length || 0))
      .catch(() => setAlertCount(0));
  }, [pathname]);

  if (pathname === "/erp/login") return null;

  const isActive = (href: string) => pathname === href || (href !== "/erp/dashboard" && pathname.startsWith(href));

  return (
    <aside
      className={cn(
        "hidden lg:flex fixed top-0 bottom-0 left-0 bg-white/95 backdrop-blur-xl border-r border-[#EBE6F0] flex-col z-30 select-none overflow-x-hidden min-w-0 transition-[width] duration-200 ease-in-out",
        isCollapsed ? "w-20" : "w-64"
      )}
    >
      {/* 1. BRAND HEADER BLOCK */}
      <div
        className={cn(
          "h-16 border-b border-[#EBE6F0] flex items-center shrink-0 min-w-0 w-full",
          isCollapsed ? "px-2 justify-center" : "px-3.5 justify-between"
        )}
      >
        {isCollapsed ? (
          <Link
            href="/erp/dashboard"
            aria-label="Barnali Fashion Dashboard"
            title="Barnali Fashion Dashboard"
            className="group flex items-center justify-center"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#BE123C] to-[#7C3AED] flex items-center justify-center shadow-xs p-0.5 group-hover:scale-105 transition-transform">
              <div className="w-full h-full rounded-[10px] border border-white/25 flex items-center justify-center font-serif font-bold text-xs text-white tracking-wider">
                BF
              </div>
            </div>
          </Link>
        ) : (
          <>
            <Link href="/erp/dashboard" className="flex items-center gap-2.5 min-w-0 group">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#BE123C] to-[#7C3AED] flex items-center justify-center shadow-xs p-0.5 shrink-0 group-hover:scale-105 transition-transform">
                <div className="w-full h-full rounded-[10px] border border-white/25 flex items-center justify-center font-serif font-bold text-sm text-white tracking-wider">
                  BF
                </div>
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm tracking-tight text-[#18141E] leading-none truncate">
                  Barnali Fashion
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[9px] font-bold tracking-wider text-[#7C3AED] leading-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] ring-2 ring-[#10B981]/20" />
                  <span className="uppercase">BOUTIQUE ERP</span>
                </div>
              </div>
            </Link>

            <button
              type="button"
              onClick={toggleSidebar}
              title="Collapse Sidebar (Ctrl+B)"
              aria-label="Collapse Sidebar"
              className="w-8 h-8 rounded-lg text-[#5B5566] hover:text-[#18141E] hover:bg-[#F5F2F8] border border-transparent hover:border-[#EBE6F0] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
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
            className="w-11 h-9 rounded-xl text-[#5B5566] hover:text-[#18141E] bg-[#F5F2F8]/80 hover:bg-[#F5F2F8] border border-[#EBE6F0] flex items-center justify-center shadow-2xs transition-all cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3. PROMINENT QUICK-ACTION (+ NEW BOOKING) */}
      <div className={cn("shrink-0 min-w-0 w-full", isCollapsed ? "pt-2 pb-1 px-2 flex justify-center" : "pt-3 pb-1.5 px-3")}>
        {isCollapsed ? (
          <Link
            href="/erp/bookings/new"
            aria-label="Create New Booking"
            title="Create New Booking"
            className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#BE123C] to-[#E11D48] text-white flex items-center justify-center shadow-[0_4px_14px_rgba(190,18,60,0.35)] hover:scale-105 active:scale-95 transition-all shrink-0"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </Link>
        ) : (
          <Link
            href="/erp/bookings/new"
            title="Create New Booking"
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-gradient-to-r from-[#BE123C] to-[#E11D48] hover:from-[#9F1239] hover:to-[#BE123C] text-white font-semibold text-xs rounded-xl shadow-[0_4px_14px_rgba(190,18,60,0.25)] hover:shadow-[0_6px_18px_rgba(190,18,60,0.35)] active:scale-[0.99] transition-all min-w-0 truncate"
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            <span className="truncate">Create New Booking</span>
          </Link>
        )}
      </div>

      {/* 4. NAVIGATION LINKS (Strictly overflow-x-hidden) */}
      <nav
        className={cn(
          "flex-1 overflow-y-auto overflow-x-hidden min-w-0 w-full py-2",
          isCollapsed ? "px-2 space-y-2.5" : "px-3 space-y-3.5"
        )}
        aria-label="Main"
      >
        {/* OPERATIONS */}
        <div className="space-y-0.5 min-w-0 w-full">
          {!isCollapsed && (
            <div className="text-[10px] font-bold tracking-wider uppercase px-3 pb-1 text-[#8C8499] truncate">
              OPERATIONS
            </div>
          )}
          {OPERATIONS_NAV.map((item) => (
            <NavLink
              key={item.href}
              {...item}
              active={isActive(item.href)}
              badge={item.href === "/erp/dashboard" && alertCount > 0 ? alertCount : undefined}
              isCollapsed={isCollapsed}
            />
          ))}
        </div>

        {/* CLIENT BOOK */}
        <div
          className={cn(
            "space-y-0.5 min-w-0 w-full",
            isCollapsed ? "pt-1 border-t border-[#EBE6F0]/80" : "pt-2 border-t border-[#EBE6F0]/70"
          )}
        >
          {!isCollapsed && (
            <div className="text-[10px] font-bold tracking-wider uppercase px-3 pb-1 text-[#8C8499] truncate">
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
            isCollapsed ? "pt-1 border-t border-[#EBE6F0]/80" : "pt-2 border-t border-[#EBE6F0]/70"
          )}
        >
          {!isCollapsed && (
            <div className="text-[10px] font-bold tracking-wider uppercase px-3 pb-1 text-[#8C8499] truncate">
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
              isCollapsed ? "pt-1 border-t border-[#EBE6F0]/80" : "pt-2 border-t border-[#EBE6F0]/70"
            )}
          >
            {!isCollapsed && (
              <div className="text-[10px] font-bold tracking-wider uppercase px-3 pb-1 text-[#8C8499] truncate">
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
          "border-t border-[#EBE6F0] bg-white/80 shrink-0 min-w-0 w-full overflow-hidden",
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
                  isAdmin ? "bg-gradient-to-br from-[#BE123C] to-[#7C3AED]" : "bg-[#5B5566]"
                )}
              >
                {isAdmin ? <ShieldCheck className="w-5 h-5" /> : <User className="w-5 h-5" />}
              </div>

              {/* Logout button */}
              <button
                type="button"
                onClick={logout}
                title="Log out of ERP"
                aria-label="Log out"
                className="w-9 h-9 flex items-center justify-center text-[#8C8499] hover:text-[#E11D48] hover:bg-[#FFE4E6] rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="p-2.5 bg-white rounded-xl border border-[#EBE6F0] shadow-2xs flex items-center justify-between gap-2 min-w-0 w-full">
              <div className="flex items-center gap-2.5 min-w-0 truncate">
                <div
                  className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-2xs",
                    isAdmin ? "bg-gradient-to-br from-[#BE123C] to-[#7C3AED] text-white" : "bg-[#5B5566] text-white"
                  )}
                >
                  {isAdmin ? <ShieldCheck className="w-4 h-4" /> : <User className="w-4 h-4" />}
                </div>
                <div className="min-w-0 truncate">
                  <div className="text-xs font-semibold text-[#18141E] truncate leading-tight">{user.name}</div>
                  <div className="num text-[10px] text-[#5B5566] capitalize leading-tight mt-0.5 truncate">
                    {user.role} · @{user.username}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                title="Log out of ERP"
                aria-label="Log out"
                className="w-8 h-8 flex items-center justify-center text-[#8C8499] hover:text-[#E11D48] hover:bg-[#FFE4E6] rounded-lg shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )
        ) : (
          <Link
            href="/erp/login"
            className={cn(
              "flex items-center justify-center bg-gradient-to-r from-[#BE123C] to-[#7C3AED] text-white font-semibold shadow-sm transition-all",
              isCollapsed ? "w-10 h-10 rounded-xl text-xs mx-auto" : "w-full min-h-10 rounded-full text-xs"
            )}
            title="Staff Login"
          >
            {isCollapsed ? <User className="w-4 h-4" /> : "Staff Login"}
          </Link>
        )}

        {!isCollapsed && (
          <div className="px-3 py-1.5 bg-[#F5F2F8] rounded-lg text-[10.5px] text-[#5B5566] border border-[#EBE6F0] flex items-center justify-between min-w-0">
            <span className="truncate">LIC Office Rd, Bargarh</span>
            <span className="shrink-0 ml-2 text-[#8C8499]">Bargarh, Odisha</span>
          </div>
        )}
      </div>
    </aside>
  );
}
