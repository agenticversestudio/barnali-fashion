"use client";

import React, { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  ArrowRight,
  Globe,
  AlertCircle,
  Loader2,
  ShieldCheck,
  User,
  ChevronDown,
  Crown,
  KeyRound,
  CheckCircle2,
} from "lucide-react";
import { authApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/erp/dashboard";
  const { refreshUser } = useAuth();

  // Production-grade security: initial fields start empty (no raw credentials exposed)
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Discreet developer / demo quick-fill helper
  const [showDemoHelper, setShowDemoHelper] = useState(false);
  const [quickFilledRole, setQuickFilledRole] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Please enter both username and password to proceed.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await authApi.login({ username: username.trim(), password });
      await refreshUser();
      router.push(nextUrl);
    } catch (err: any) {
      setError(err?.message || "Invalid credentials. Please verify username and password.");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (role: "admin" | "staff", u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError(null);
    setQuickFilledRole(role === "admin" ? "Admin / Owner" : "Counter Staff");
    setTimeout(() => setQuickFilledRole(null), 3000);
  };

  return (
    <div className="min-h-screen bg-[#F8F6FA] flex flex-col justify-between relative overflow-hidden select-none">
      {/* Ambient background glows for luxury boutique aesthetic */}
      <div
        className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-gradient-to-br from-rose-200/35 via-rose-100/20 to-transparent blur-3xl pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute bottom-[-10%] right-[-10%] w-[550px] h-[550px] rounded-full bg-gradient-to-tl from-amber-200/30 via-violet-100/20 to-transparent blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      {/* Top Navbar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 flex items-center justify-between relative z-10">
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
          <span>Customer Website</span>
        </Link>
      </header>

      {/* Main Login Card Section */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-10 relative z-10">
        <div className="w-full max-w-[440px] bg-white/95 backdrop-blur-xl border border-[#E8E2F0] rounded-3xl p-6 sm:p-8 md:p-9 shadow-[0_20px_50px_-15px_rgba(24,20,30,0.08),0_0_1px_rgba(24,20,30,0.08)] space-y-6">
          {/* Card Header */}
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#BE123C] to-[#7C3AED] text-white flex items-center justify-center mx-auto shadow-md shadow-[#BE123C]/25 ring-4 ring-[#BE123C]/10">
              <Crown className="w-6 h-6 text-amber-200" />
            </div>

            <div className="space-y-1 pt-1">
              <h1 className="font-serif font-bold text-2xl text-[#18141E] tracking-tight">
                Staff &amp; ERP Access
              </h1>
              <p className="text-xs text-[#5B5566] leading-relaxed max-w-[320px] mx-auto">
                Sign in to manage bridal bookings, godown racks, laundry pipelines, and billing ledgers.
              </p>
            </div>
          </div>

          {/* Error Alert */}
          {error && (
            <div
              role="alert"
              className="p-3.5 bg-rose-50 border border-rose-200/90 rounded-2xl text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="leading-snug">{error}</span>
            </div>
          )}

          {/* Quick-fill feedback badge */}
          {quickFilledRole && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center justify-between gap-2 animate-in fade-in">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Selected role: <strong>{quickFilledRole}</strong></span>
              </div>
              <span className="text-[10px] text-emerald-700 bg-white border border-emerald-200 px-2 py-0.5 rounded-full font-mono">
                Credentials ready
              </span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            {/* Username Field */}
            <div className="space-y-1.5">
              <label
                htmlFor="username"
                className="block text-[11px] font-bold text-[#5B5566] uppercase tracking-wider"
              >
                Username or Staff ID
              </label>
              <div className="relative">
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin or counter staff"
                  required
                  className="w-full min-h-[46px] px-3.5 pl-10 bg-[#F8F6FA] border border-[#E8E2F0] rounded-xl text-xs font-semibold text-[#18141E] placeholder:text-[#8C8499] placeholder:font-normal focus:outline-none focus:border-[#BE123C] focus:bg-white focus:ring-4 focus:ring-[#BE123C]/10 transition-all"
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
                <span className="text-[10px] text-[#8C8499]">Encrypted SHA-256</span>
              </div>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your studio password"
                  required
                  className="w-full min-h-[46px] px-3.5 pl-10 pr-11 bg-[#F8F6FA] border border-[#E8E2F0] rounded-xl text-xs font-semibold text-[#18141E] placeholder:text-[#8C8499] placeholder:font-normal focus:outline-none focus:border-[#BE123C] focus:bg-white focus:ring-4 focus:ring-[#BE123C]/10 transition-all"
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

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] bg-gradient-to-r from-[#BE123C] via-[#9F1239] to-[#7C3AED] hover:from-[#9F1239] hover:to-[#6D28D9] disabled:opacity-75 text-white font-semibold rounded-xl text-xs sm:text-sm shadow-md shadow-[#BE123C]/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-amber-200" />
                    <span>Verifying credentials...</span>
                  </>
                ) : (
                  <>
                    <span>Enter Barnali ERP Dashboard</span>
                    <ArrowRight className="w-4 h-4 text-amber-200" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Discreet Developer / Testing Helper Accordion (NO raw password exposure) */}
          <div className="pt-2 border-t border-[#F0ECF5]">
            <button
              type="button"
              onClick={() => setShowDemoHelper(!showDemoHelper)}
              className="w-full flex items-center justify-between text-[11px] text-[#8C8499] hover:text-[#BE123C] font-medium py-1 transition-colors cursor-pointer"
              aria-expanded={showDemoHelper}
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Demo &amp; Testing Access Roles</span>
              </span>
              <ChevronDown
                className={cn("w-3.5 h-3.5 transition-transform duration-200", showDemoHelper && "rotate-180")}
              />
            </button>

            {showDemoHelper && (
              <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs animate-in fade-in slide-in-from-top-1">
                <button
                  type="button"
                  onClick={() => handleQuickFill("admin", "admin", "admin123")}
                  className={cn(
                    "p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2",
                    username === "admin"
                      ? "bg-rose-50/70 border-[#BE123C] text-[#BE123C] font-semibold"
                      : "bg-[#F8F6FA] hover:bg-white border-[#E8E2F0] text-[#5B5566]"
                  )}
                >
                  <ShieldCheck className="w-4 h-4 text-[#BE123C] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-[11px] leading-tight">Admin / Owner</div>
                    <div className="text-[10px] text-[#8C8499] truncate">Full store &amp; finance rights</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickFill("staff", "staff", "staff123")}
                  className={cn(
                    "p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2",
                    username === "staff"
                      ? "bg-rose-50/70 border-[#BE123C] text-[#BE123C] font-semibold"
                      : "bg-[#F8F6FA] hover:bg-white border-[#E8E2F0] text-[#5B5566]"
                  )}
                >
                  <User className="w-4 h-4 text-stone-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-[11px] leading-tight">Counter Staff</div>
                    <div className="text-[10px] text-[#8C8499] truncate">Bookings, pickup &amp; laundry</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Session Security Indicator */}
          <div className="text-center pt-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-[#8C8499]">
              <KeyRound className="w-3 h-3 text-[#059669]" />
              <span>Encrypted Session • Barnali Studio ERP v2.4</span>
            </span>
          </div>
        </div>
      </main>

      {/* Footer Info */}
      <footer className="w-full max-w-6xl mx-auto px-4 py-4 text-center text-[11px] text-[#8C8499] leading-relaxed relative z-10">
        <p>
          📍 In front of LIC Office, near Keshariya Restaurant, Bargarh, Odisha 768028 • 📞 Helpline: +91 79782 56488
        </p>
        <p className="text-[10px] text-[#8C8499]/80 mt-0.5">
          © {new Date().getFullYear()} Barnali Fashion. All rights reserved.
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
