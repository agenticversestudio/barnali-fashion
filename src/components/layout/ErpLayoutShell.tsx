"use client";

import React, { Suspense } from "react";
import { usePathname } from "next/navigation";
import { ErpSidebar } from "./ErpSidebar";
import { ErpHeader } from "./ErpHeader";
import { MobileBottomNav } from "./MobileBottomNav";
import { useSidebar } from "@/context/SidebarContext";
import { cn } from "@/lib/utils";

export function ErpLayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/erp/login";
  const { isCollapsed } = useSidebar();

  // Login page has its own standalone, balanced full-screen layout.
  // It must NOT inherit the ERP sidebar, header, bottom nav, or the lg:pl left offset.
  if (isLoginPage) {
    return (
      <div className="min-h-screen bg-[#F8F6FA] font-sans text-[#18141E] antialiased selection:bg-[#BE123C] selection:text-white">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans text-[#18141E] antialiased selection:bg-[#BE123C] selection:text-white overflow-x-hidden min-w-0">
      {/* Desktop Sidebar: Only rendered on authenticated ERP pages at lg: (1024px+) */}
      <Suspense fallback={<div className={cn("bg-white/85 backdrop-blur-xl fixed inset-y-0 left-0 hidden lg:block border-r border-[#EBE6F0]", isCollapsed ? "w-20" : "w-64")} />}>
        <ErpSidebar />
      </Suspense>

      {/* Content Area: dynamically shifts between lg:pl-20 (rail) and lg:pl-64 (expanded) */}
      <div className={cn(
        "flex flex-col flex-1 min-w-0 transition-[padding] duration-200 ease-in-out",
        isCollapsed ? "lg:pl-20" : "lg:pl-64"
      )}>
        <Suspense fallback={<div className="h-16 bg-white/80 backdrop-blur-md border-b border-[#E8E2F0]" />}>
          <ErpHeader />
        </Suspense>

        <main className="flex-1 p-3.5 sm:p-5 md:p-8 pb-28 lg:pb-8 max-w-7xl w-full mx-auto min-w-0">
          {children}
        </main>

        <Suspense fallback={null}>
          <MobileBottomNav />
        </Suspense>
      </div>
    </div>
  );
}
