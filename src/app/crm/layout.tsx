import React, { Suspense } from "react";
import { AuthProvider } from "@/context/AuthContext";
import { SidebarProvider } from "@/context/SidebarContext";
import { CrmLayoutShell } from "@/components/layout/CrmLayoutShell";

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <SidebarProvider>
        <Suspense fallback={<div className="min-h-screen bg-ivory">{children}</div>}>
          <CrmLayoutShell>{children}</CrmLayoutShell>
        </Suspense>
      </SidebarProvider>
    </AuthProvider>
  );
}
