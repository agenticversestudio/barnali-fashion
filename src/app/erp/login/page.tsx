"use client";

import React, { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Globe,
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

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/erp/dashboard";
  const { refreshUser } = useAuth();

  // Secure initial state: clean inputs with zero raw credentials exposed
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Discreet quick-fill feedback
  const [quickFilledRole, setQuickFilledRole] = useState<string | null>(null);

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

  const handleQuickFill = (role: "admin" | "staff") => {
    if (role === "admin") {
      setUsername("admin");
      setPassword("admin123");
      setQuickFilledRole("Admin / Owner");
    } else {
      setUsername("staff");
      setPassword("staff123");
      setQuickFilledRole("Counter Staff");
    }
    setError(null);
    setTimeout(() => setQuickFilledRole(null), 3000);
  };

  return (
    <div className="min-h-screen bg-[#F8F6FA] flex flex-col justify-between relative overflow-hidden select-none">
      {/* Ambient background glows for luxury boutique aura */}
      <div
        className="absolute -top-32 -left-32 w-[550px] h-[550px] rounded-full bg-gradient-to-br from-rose-200/40 via-rose-100/20 to-transparent blur-3xl pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute -bottom-32 -right-32 w-[600px] h-[600px] rounded-full bg-gradient-to-tl from-amber-200/30 via-violet-100/20 to-transparent blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      {/* Top Navbar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 flex items-center justify-between relative z-10">
        <Link
          href="/"
          className="flex items-center gap-2.5 group transition-transform active:scale-95"
          aria-label="Barnali Fashion Home"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#BE123C] to-[#881337] text-amber-200 font-serif font-bold flex items-center justify-center text-sm shadow-sm shadow-[#BE123C]/20 border border-[#BE123C]/30">
            BF
          </div>
          <div>
            <span className="font-serif font-bold text-xs sm:text-sm text-[#18141E] tracking-widest block leading-none">
              BARNALI FASHION
            </span>
            <span className="text-[10px] text-[#B45309] font-medium tracking-wide mt-0.5 block leading-tight">
              Bridal &amp; Luxury Festive Studio
            </span>
          </div>
        </Link>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 min-h-[38px] rounded-full bg-white/90 hover:bg-white border border-[#E8E2F0] text-xs font-semibold text-[#5B5566] hover:text-[#BE123C] shadow-2xs transition-colors backdrop-blur-md"
        >
          <Globe className="w-3.5 h-3.5 text-[#D97706]" />
          <span>Customer Showroom</span>
        </Link>
      </header>

      {/* Main Container: Centered on mobile/tablet, 2-Column Split on Desktop */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-8 md:py-10 relative z-10">
        <div className="w-full max-w-md lg:max-w-4xl xl:max-w-[980px] bg-white/95 backdrop-blur-2xl rounded-3xl border border-[#E8E2F0] shadow-[0_24px_70px_-15px_rgba(24,20,30,0.10),0_0_1px_rgba(24,20,30,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          
          {/* =========================================================================
             LEFT PANEL (Desktop Only, lg:col-span-5): Boutique Brand Showcase
             ========================================================================= */}
          <div className="hidden lg:flex lg:col-span-5 bg-gradient-to-br from-[#4A0E17] via-[#6B1D2F] to-[#1F0A10] text-white p-8 xl:p-10 flex-col justify-between relative overflow-hidden">
            {/* Interior Ambient Glows */}
            <div
              className="absolute -top-20 -left-20 w-64 h-64 rounded-full bg-[#BE123C]/30 blur-2xl pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute -bottom-20 -right-20 w-64 h-64 rounded-full bg-amber-500/20 blur-2xl pointer-events-none"
              aria-hidden="true"
            />

            {/* Top Brand Identity */}
            <div className="relative z-10 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-amber-200 text-[11px] font-semibold tracking-wide">
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                <span>Executive Boutique Portal</span>
              </div>

              <div>
                <h2 className="font-serif font-bold text-2xl xl:text-3xl text-white tracking-tight leading-snug">
                  Barnali Fashion
                </h2>
                <p className="text-xs text-rose-200/80 font-medium tracking-wider uppercase mt-1">
                  Bridal &amp; Festive Couture ERP
                </p>
                <p className="text-xs text-rose-100/70 mt-3 leading-relaxed">
                  Unified operations console for designer inventory management, godown racks, client trials, and security deposit ledgers.
                </p>
              </div>

              {/* Value Pillars */}
              <div className="pt-4 space-y-3 border-t border-white/10">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Layers className="w-4 h-4 text-amber-300" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">Couture Inventory &amp; Racks</div>
                    <div className="text-[11px] text-rose-200/70 leading-snug mt-0.5">
                      Live tracking across lehengas, sherwanis, sarees &amp; jewellery.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Calendar className="w-4 h-4 text-amber-300" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">Smart Buffer &amp; Fittings</div>
                    <div className="text-[11px] text-rose-200/70 leading-snug mt-0.5">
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
                    <div className="text-[11px] text-rose-200/70 leading-snug mt-0.5">
                      Instant WhatsApp slips, deposit refunds, and cash closing.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Physical Studio Details */}
            <div className="relative z-10 pt-6 border-t border-white/10 space-y-2 text-[11px] text-rose-200/80">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">LIC Office Road, Bargarh, Odisha</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-amber-300 shrink-0" />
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
              <div className="lg:hidden flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#BE123C] to-[#881337] text-amber-200 font-serif font-bold flex items-center justify-center text-xs shadow-xs">
                  BF
                </div>
                <div>
                  <span className="font-serif font-bold text-xs text-[#18141E] tracking-wider block">
                    BARNALI FASHION
                  </span>
                  <span className="text-[9.5px] text-[#B45309] block">Bargarh Studio ERP</span>
                </div>
              </div>

              <h1 className="font-serif font-bold text-2xl sm:text-3xl text-[#18141E] tracking-tight">
                Staff Sign In
              </h1>
              <p className="text-xs sm:text-[13px] text-[#5B5566] mt-1 leading-relaxed">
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

            {/* Subtle Quick-fill Notification Banner */}
            {quickFilledRole && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200/80 rounded-xl text-emerald-800 text-xs flex items-center justify-between gap-2 animate-in fade-in">
                <div className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Role loaded: <strong>{quickFilledRole}</strong></span>
                </div>
                <span className="text-[10px] text-emerald-700 bg-white border border-emerald-200 px-2 py-0.5 rounded-full font-mono">
                  Ready to sign in
                </span>
              </div>
            )}

            {/* Sign In Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              {/* Username Field */}
              <div className="space-y-1.5">
                <label
                  htmlFor="username"
                  className="block text-[11px] font-bold text-[#5B5566] uppercase tracking-wider"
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
                    className="w-full min-h-[48px] px-3.5 pl-10 bg-[#F8F6FA] border border-[#E8E2F0] rounded-xl text-xs sm:text-sm font-semibold text-[#18141E] placeholder:text-[#8C8499] placeholder:font-normal focus:outline-none focus:border-[#BE123C] focus:bg-white focus:ring-4 focus:ring-[#BE123C]/10 transition-all"
                  />
                  <User className="w-4 h-4 text-[#8C8499] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Password Field */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="block text-[11px] font-bold text-[#5B5566] uppercase tracking-wider"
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
                    className="w-full min-h-[48px] px-3.5 pl-10 pr-11 bg-[#F8F6FA] border border-[#E8E2F0] rounded-xl text-xs sm:text-sm font-semibold text-[#18141E] placeholder:text-[#8C8499] placeholder:font-normal focus:outline-none focus:border-[#BE123C] focus:bg-white focus:ring-4 focus:ring-[#BE123C]/10 transition-all"
                  />
                  <Lock className="w-4 h-4 text-[#8C8499] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#8C8499] hover:text-[#18141E] rounded-lg transition-colors cursor-pointer"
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
                  className="w-full min-h-[48px] sm:min-h-[50px] bg-gradient-to-r from-[#BE123C] via-[#9F1239] to-[#7C3AED] hover:from-[#9F1239] hover:to-[#6D28D9] disabled:opacity-75 text-white font-semibold rounded-xl text-xs sm:text-sm shadow-md shadow-[#BE123C]/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-200" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to ERP</span>
                      <ArrowRight className="w-4 h-4 text-amber-200" />
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Discreet Testing Roles (Clean, unobtrusive footer line) */}
            <div className="pt-4 border-t border-[#F0ECF5] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#8C8499]">
              <div className="flex items-center gap-1.5 text-[11px]">
                <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Demo testing:</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickFill("admin")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer",
                    username === "admin"
                      ? "bg-rose-50 border-[#BE123C] text-[#BE123C] font-semibold"
                      : "bg-[#F8F6FA] hover:bg-white border-[#E8E2F0] text-[#5B5566]"
                  )}
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickFill("staff")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer",
                    username === "staff"
                      ? "bg-rose-50 border-[#BE123C] text-[#BE123C] font-semibold"
                      : "bg-[#F8F6FA] hover:bg-white border-[#E8E2F0] text-[#5B5566]"
                  )}
                >
                  Staff
                </button>
              </div>
            </div>

            {/* Mobile / Tablet Studio Location Info */}
            <div className="lg:hidden pt-2 text-center text-[10.5px] text-[#8C8499]">
              In front of LIC Office, near Keshariya Restaurant, Bargarh, Odisha
            </div>
          </div>
        </div>
      </main>

      {/* Global Minimal Footer */}
      <footer className="w-full max-w-6xl mx-auto px-4 py-3 text-center text-[11px] text-[#8C8499] relative z-10">
        <p className="text-[10.5px] text-[#8C8499]/90">
          © {new Date().getFullYear()} Barnali Fashion • Bargarh Bridal &amp; Festive Couture Studio ERP v2.4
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
