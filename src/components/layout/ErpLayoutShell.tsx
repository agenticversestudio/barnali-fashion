"use client";

import React, { Suspense } from "react";
import { usePathname } from "next/navigation";
import { ErpSidebar } from "./ErpSidebar";
import { ErpHeader } from "./ErpHeader";
import { MobileBottomNav } from "./MobileBottomNav";

export function ErpLayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/erp/login";

  // Login page has its own standalone, balanced full-screen layout.
  // It must NOT inherit the ERP sidebar, header, bottom nav, or the lg:pl-64 left offset.
  if (isLoginPage) {
    return (
      <div className="min-h-screen bg-[#F8F6FA] font-sans text-[#18141E] antialiased selection:bg-[#BE123C] selection:text-white">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans text-[#18141E] antialiased selection:bg-[#BE123C] selection:text-white">
      {/* Desktop Sidebar: Only rendered on authenticated ERP pages at lg: (1024px+) */}
      <Suspense fallback={<div className="w-64 bg-white/85 backdrop-blur-xl fixed inset-y-0 left-0 hidden lg:block border-r border-[#EBE6F0]" />}>
        <ErpSidebar />
      </Suspense>

      {/* Content Area: lg:pl-64 creates space ONLY when the desktop sidebar is present */}
      <div className="lg:pl-64 flex flex-col flex-1 min-w-0">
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
