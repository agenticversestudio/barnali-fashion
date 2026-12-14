"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Shirt, Sparkles, ClipboardList, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { alertsApi } from "@/lib/api";

const NAV_ITEMS = [
  { label: "Alerts", href: "/crm/dashboard", icon: Bell },
  { label: "Orders", href: "/crm/bookings", icon: ClipboardList },
  { label: "Costumes", href: "/crm/inventory", icon: Shirt },
  { label: "Return / Care", href: "/crm/operations/laundry", icon: Sparkles },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const [alertCount, setAlertCount] = useState<number>(0);

  useEffect(() => {
    alertsApi
      .list()
      .then((res) => setAlertCount(res.alerts?.length || 0))
      .catch(() => setAlertCount(0));
  }, [pathname]);

  if (pathname === "/crm/login") return null;

  return (
    <nav
      aria-label="Main"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-chrome/95 backdrop-blur-xl border-t border-line shadow-[0_-4px_20px_rgba(30,20,45,0.06)] select-none"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="h-16 flex items-stretch justify-around">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || (item.href !== "/crm/dashboard" && pathname.startsWith(item.href));
          const Icon = item.icon;
          const badge = item.href === "/crm/dashboard" && alertCount > 0 ? alertCount : undefined;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex-1 min-h-11 flex flex-col items-center justify-center gap-1 transition-colors",
                active ? "text-accent" : "text-mute active:text-ink"
              )}
            >
              {active && <span className="absolute top-0 left-1/2 -translate-x-1/2 h-[3px] w-8 rounded-b-full bg-accent" />}
              <span className="relative">
                <Icon className={cn("w-[22px] h-[22px]", active ? "stroke-[2.2]" : "stroke-[1.75]")} />
                {badge !== undefined && (
                  <span className="num absolute -top-1.5 -right-3 min-w-4 text-center bg-[#E11D48] text-white text-[9px] font-bold px-1 py-px rounded-full leading-tight ring-2 ring-white">
                    {badge}
                  </span>
                )}
              </span>
              <span className={cn("text-[11px] leading-none tracking-tight", active ? "font-semibold" : "font-medium")}>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("bf-open-mobile-drawer"))}
          aria-label="Open full navigation menu"
          className="relative flex-1 min-h-11 flex flex-col items-center justify-center gap-1 text-mute active:text-ink transition-colors cursor-pointer"
        >
          <Menu className="w-[22px] h-[22px] stroke-[1.75]" />
          <span className="text-[11px] leading-none tracking-tight font-medium">More</span>
        </button>
      </div>
    </nav>
  );
}
