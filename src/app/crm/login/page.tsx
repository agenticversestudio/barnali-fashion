"use client";

import React, { useState, Suspense } from "react";
import { Cormorant_Garamond } from "next/font/google";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  Loader2,
  User,
  Crown,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Phone,
  MapPin,
  Calendar,
  Layers,
} from "lucide-react";
import { authApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/ui/BrandMark";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  // Same-origin /crm/ paths only (open-redirect guard). Old bookmarks carrying /erp/... are mapped to /crm/...
  const mappedNext = rawNext?.startsWith("/erp/") ? `/crm/${rawNext.slice("/erp/".length)}` : rawNext;
  const nextUrl = mappedNext && mappedNext.startsWith("/crm/") && !mappedNext.startsWith("//") ? mappedNext : "/crm/dashboard";
  const { refreshUser } = useAuth();

  // Secure initial state: clean inputs with zero raw credentials exposed
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Please enter both username and password to continue.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await authApi.login({ username: username.trim(), password });
      await refreshUser();
      router.push(nextUrl);
    } catch (err: any) {
      setError(err?.message || "Invalid username or password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F6FA] [html[data-theme='dark']_&]:bg-[#070B12] flex flex-col justify-between relative overflow-hidden select-none">
      {/* Ambient background glows for luxury boutique aura */}
      <div
        className="absolute -top-32 -left-32 w-[550px] h-[550px] rounded-full bg-gradient-to-br from-rose-200/40 via-rose-100/20 to-transparent [html[data-theme='dark']_&]:from-[#2563EB]/16 [html[data-theme='dark']_&]:via-[#0EA5E9]/10 blur-3xl pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute -bottom-32 -right-32 w-[600px] h-[600px] rounded-full bg-gradient-to-tl from-amber-200/30 via-violet-100/20 to-transparent [html[data-theme='dark']_&]:from-[#0EA5E9]/12 [html[data-theme='dark']_&]:via-[#6366F1]/10 blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      {/* Top Navbar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3" aria-label="Barnali Fashion">
          <BrandMark variant="login" size="sm" fetchOnMount={false} />
          <div>
            <span className={cn(cormorant.className, "font-semibold text-xl sm:text-[22px] text-[#18141E] [html[data-theme='dark']_&]:text-[#F8FAFC] tracking-[0.16em] block leading-none")}>
              BARNALI FASHION
            </span>
            <span className="text-[11px] text-[#B45309] [html[data-theme='dark']_&]:text-[#94A3B8] font-medium tracking-wide mt-1 block leading-snug">
              Bridal &amp; Luxury Festive Studio
            </span>
          </div>
        </div>

        <div className="flex items-center">
          <ThemeToggle variant="icon" className="w-9 h-9" />
        </div>
      </header>

      {/* Main Container: Centered on mobile/tablet, 2-Column Split on Desktop */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-8 md:py-10 relative z-10">
        <div className="w-full max-w-md lg:max-w-4xl xl:max-w-[980px] bg-white/95 [html[data-theme='dark']_&]:bg-[#0F172A]/92 backdrop-blur-2xl rounded-3xl border border-[#E8E2F0] [html[data-theme='dark']_&]:border-[#38BDF8]/20 shadow-[0_24px_70px_-15px_rgba(24,20,30,0.10),0_0_1px_rgba(24,20,30,0.08)] [html[data-theme='dark']_&]:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          
          {/* =========================================================================
             LEFT PANEL (Desktop Only, lg:col-span-5): Boutique Brand Showcase
             ========================================================================= */}
          <div className="hidden lg:flex lg:col-span-5 bg-gradient-to-br from-[#4A0E17] via-[#6B1D2F] to-[#1F0A10] [html[data-theme='dark']_&]:from-[#162747] [html[data-theme='dark']_&]:via-[#0F1D36] [html[data-theme='dark']_&]:to-[#0B1324] [html[data-theme='dark']_&]:border-r [html[data-theme='dark']_&]:border-[#38BDF8]/15 text-white p-8 xl:p-10 flex-col justify-between relative overflow-hidden">
            {/* Interior Ambient Glows */}
            <div
              className="absolute -top-20 -left-20 w-64 h-64 rounded-full bg-[#BE123C]/30 [html[data-theme='dark']_&]:bg-[#2563EB]/25 blur-2xl pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute -bottom-20 -right-20 w-64 h-64 rounded-full bg-amber-500/20 [html[data-theme='dark']_&]:bg-[#0EA5E9]/15 blur-2xl pointer-events-none"
              aria-hidden="true"
            />

            {/* Top Brand Identity */}
            <div className="relative z-10 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-amber-200 [html[data-theme='dark']_&]:text-[#BAE6FD] [html[data-theme='dark']_&]:border-[#38BDF8]/25 text-[11px] font-semibold tracking-wide">
                <Crown className="w-3.5 h-3.5 text-amber-300 [html[data-theme='dark']_&]:text-[#38BDF8]" />
                <span>Executive Boutique Portal</span>
              </div>

              <div>
                <h2 className={cn(cormorant.className, "font-semibold text-[32px] xl:text-[38px] text-white tracking-wide leading-[1.08]")}>
                  Barnali Fashion
                </h2>
                <p className="text-xs text-rose-200/80 [html[data-theme='dark']_&]:text-[#7DD3FC] font-medium tracking-wider uppercase mt-1">
                  Bridal &amp; Festive Couture CRM
                </p>
                <p className="text-xs text-rose-100/75 [html[data-theme='dark']_&]:text-[#CBD5E1] mt-3 leading-relaxed">
                  Unified operations console for designer inventory management, godown racks, client trials, and security deposit ledgers.
                </p>
              </div>

              {/* Value Pillars */}
              <div className="pt-4 space-y-3 border-t border-white/10">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Layers className="w-4 h-4 text-amber-300 [html[data-theme='dark']_&]:text-[#38BDF8]" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">Couture Inventory &amp; Racks</div>
                    <div className="text-[11px] text-rose-200/75 [html[data-theme='dark']_&]:text-[#94A3B8] leading-snug mt-0.5">
                      Live tracking across lehengas, sherwanis, sarees &amp; jewellery.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Calendar className="w-4 h-4 text-amber-300 [html[data-theme='dark']_&]:text-[#38BDF8]" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">Smart Buffer &amp; Fittings</div>
                    <div className="text-[11px] text-rose-200/75 [html[data-theme='dark']_&]:text-[#94A3B8] leading-snug mt-0.5">
                      1-day sanitation buffer and automated countdown alerts.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">Transparent Ledgers</div>
                    <div className="text-[11px] text-rose-200/75 [html[data-theme='dark']_&]:text-[#94A3B8] leading-snug mt-0.5">
                      Instant WhatsApp slips, deposit refunds, and cash closing.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Physical Studio Details */}
            <div className="relative z-10 pt-6 border-t border-white/10 space-y-2 text-[11px] text-rose-200/80 [html[data-theme='dark']_&]:text-[#94A3B8]">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-amber-300 [html[data-theme='dark']_&]:text-[#38BDF8] shrink-0" />
                <span className="truncate">LIC Office Road, Bargarh, Odisha</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-amber-300 [html[data-theme='dark']_&]:text-[#38BDF8] shrink-0" />
                <span>Helpline: +91 79782 56488</span>
              </div>
            </div>
          </div>

          {/* =========================================================================
             RIGHT PANEL (lg:col-span-7): Clean, High-Trust Sign-In Form
             ========================================================================= */}
          <div className="col-span-1 lg:col-span-7 p-6 sm:p-8 lg:p-10 xl:p-12 flex flex-col justify-center space-y-6">
            
            {/* Header: Mobile/Tablet Brand Mark + Title */}
            <div>
              {/* Mobile Only Logo Mark */}
              <div className="lg:hidden flex items-center gap-2.5 mb-3">
                <BrandMark variant="login" size="sm" fetchOnMount={false} />
                <div>
                  <span className={cn(cormorant.className, "font-semibold text-base text-[#18141E] [html[data-theme='dark']_&]:text-[#F8FAFC] tracking-[0.14em] block leading-none")}>
                    BARNALI FASHION
                  </span>
                  <span className="text-[10.5px] text-[#B45309] [html[data-theme='dark']_&]:text-[#94A3B8] block mt-1">Bargarh Studio CRM</span>
                </div>
              </div>

              <h1 className="page-title text-2xl sm:text-[28px] tracking-tight">
                Staff Sign In
              </h1>
              <p className="text-xs sm:text-[13px] text-[#5B5566] [html[data-theme='dark']_&]:text-[#94A3B8] mt-1.5 leading-relaxed">
                Enter your authorized credentials to access your store portal.
              </p>
            </div>

            {/* Error Notification */}
            {error && (
              <div
                role="alert"
                className="p-3.5 bg-rose-50 border border-rose-200/90 rounded-2xl text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="leading-snug">{error}</span>
              </div>
            )}

            {/* Sign In Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              {/* Username Field */}
              <div className="space-y-1.5">
                <label
                  htmlFor="username"
                  className="block text-[11px] font-bold text-[#5B5566] [html[data-theme='dark']_&]:text-[#CBD5E1] uppercase tracking-wider"
                >
                  Username
                </label>
                <div className="relative">
                  <input
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    required
                    className="w-full min-h-[48px] px-3.5 pl-10 bg-[#F8F6FA] border border-[#E8E2F0] rounded-xl text-xs sm:text-sm font-semibold text-[#18141E] placeholder:text-[#8C8499] placeholder:font-normal focus:outline-none focus:border-[#BE123C] focus:bg-white focus:ring-4 focus:ring-[#BE123C]/10 [html[data-theme='dark']_&]:bg-[#0B1220] [html[data-theme='dark']_&]:border-[#334155] [html[data-theme='dark']_&]:text-[#F8FAFC] [html[data-theme='dark']_&]:placeholder:text-[#64748B] [html[data-theme='dark']_&]:focus:border-[#38BDF8] [html[data-theme='dark']_&]:focus:bg-[#0F172A] [html[data-theme='dark']_&]:focus:ring-[#38BDF8]/15 transition-all"
                  />
                  <User className="w-4 h-4 text-[#8C8499] [html[data-theme='dark']_&]:text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Password Field */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="block text-[11px] font-bold text-[#5B5566] [html[data-theme='dark']_&]:text-[#CBD5E1] uppercase tracking-wider"
                  >
                    Password
                  </label>
                </div>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    className="w-full min-h-[48px] px-3.5 pl-10 pr-11 bg-[#F8F6FA] border border-[#E8E2F0] rounded-xl text-xs sm:text-sm font-semibold text-[#18141E] placeholder:text-[#8C8499] placeholder:font-normal focus:outline-none focus:border-[#BE123C] focus:bg-white focus:ring-4 focus:ring-[#BE123C]/10 [html[data-theme='dark']_&]:bg-[#0B1220] [html[data-theme='dark']_&]:border-[#334155] [html[data-theme='dark']_&]:text-[#F8FAFC] [html[data-theme='dark']_&]:placeholder:text-[#64748B] [html[data-theme='dark']_&]:focus:border-[#38BDF8] [html[data-theme='dark']_&]:focus:bg-[#0F172A] [html[data-theme='dark']_&]:focus:ring-[#38BDF8]/15 transition-all"
                  />
                  <Lock className="w-4 h-4 text-[#8C8499] [html[data-theme='dark']_&]:text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#8C8499] hover:text-[#18141E] [html[data-theme='dark']_&]:text-[#64748B] [html[data-theme='dark']_&]:hover:text-[#F8FAFC] rounded-lg transition-colors cursor-pointer"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Submit CTA */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full min-h-[48px] sm:min-h-[50px] disabled:opacity-75 rounded-xl text-xs sm:text-sm transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-200 [html[data-theme='dark']_&]:text-[#BAE6FD]" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to CRM</span>
                      <ArrowRight className="w-4 h-4 text-amber-200 [html[data-theme='dark']_&]:text-[#BAE6FD]" />
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Mobile / Tablet Studio Location Info */}
            <div className="lg:hidden pt-2 text-center text-[10.5px] text-[#8C8499] [html[data-theme='dark']_&]:text-[#94A3B8]">
              In front of LIC Office, near Keshariya Restaurant, Bargarh, Odisha
            </div>
          </div>
        </div>
      </main>

      {/* Global Minimal Footer */}
      <footer className="w-full max-w-6xl mx-auto px-4 py-3 text-center text-[11px] text-[#8C8499] [html[data-theme='dark']_&]:text-[#94A3B8] relative z-10">
        <p className="text-[10.5px] text-[#8C8499]/90 [html[data-theme='dark']_&]:text-[#94A3B8]">
          © {new Date().getFullYear()} Barnali Fashion • Bargarh Bridal &amp; Festive Couture Studio CRM v2.4
        </p>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F6FA] flex items-center justify-center text-xs text-[#8C8499]">
          <Loader2 className="w-6 h-6 animate-spin text-[#BE123C]" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
