import React, { Suspense } from "react";
import { AuthProvider } from "@/context/AuthContext";
import { SidebarProvider } from "@/context/SidebarContext";
import { ErpLayoutShell } from "@/components/layout/ErpLayoutShell";

export default function ErpLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <SidebarProvider>
        <Suspense fallback={<div className="min-h-screen bg-[#F8F6FA]">{children}</div>}>
          <ErpLayoutShell>{children}</ErpLayoutShell>
        </Suspense>
      </SidebarProvider>
    </AuthProvider>
  );
}
