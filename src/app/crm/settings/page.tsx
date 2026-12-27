"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Settings,
  Building2,
  Clock,
  ShieldCheck,
  Save,
  Database,
  FileSpreadsheet,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Upload,
  RotateCcw,
  Image as ImageIcon,
  Smartphone,
  Tablet,
  Monitor,
  Download,
  AppWindow,
} from "lucide-react";
import { settingsApi, syncApi } from "@/lib/api";
import type { SettingsDto, SyncStatus } from "@/types/api";
import { useAuth } from "@/context/AuthContext";
import { formatDate, errMsg } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { BrandMark, emitSettingsUpdated } from "@/components/ui/BrandMark";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ChangePasswordCard } from "@/components/settings/ChangePasswordCard";
import { UserAccountsPanel } from "@/components/settings/UserAccountsPanel";
import { ChangeUsernameCard } from "@/components/settings/ChangeUsernameCard";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the selected image file."));
    reader.readAsDataURL(file);
  });
}

function compressRasterLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      try {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || maxSide) * scale));
        const height = Math.max(1, Math.round((img.height || maxSide) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("Canvas is not available in this browser."));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const preferPng = file.type === "image/png";
        let out = canvas.toDataURL(preferPng ? "image/png" : "image/webp", 0.88);
        if (out.length > 110_000) {
          out = canvas.toDataURL("image/webp", 0.78);
        }
        URL.revokeObjectURL(objectUrl);
        resolve(out);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Selected file is not a valid image."));
    };
    img.src = objectUrl;
  });
}

export default function SettingsPage() {
  const { user, isAdmin } = useAuth();
  const [settings, setSettings] = useState<SettingsDto | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  // Master Delete Code (owner only): needed for every permanent delete
  const [mcPassword, setMcPassword] = useState("");
  const [mcCode, setMcCode] = useState("");
  const [mcSaving, setMcSaving] = useState(false);
  const handleSaveMasterCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(mcCode)) { notify("The code must be exactly 4 digits."); return; }
    if (!mcPassword) { notify("Enter your login password to confirm."); return; }
    setMcSaving(true);
    try {
      await settingsApi.setMasterCode(mcPassword, mcCode);
      setSettings((s) => (s ? { ...s, masterCodeSet: true } : s));
      setMcPassword("");
      setMcCode("");
      notify("Master Delete Code saved. Keep it secret.");
    } catch (err) {
      notify(errMsg(err, "Could not save the code"));
    } finally {
      setMcSaving(false);
    }
  };
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const standaloneMatch =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(Boolean(standaloneMatch));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> });
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
      notify("Barnali Studio App installed! Launch it from your home screen or desktop with zero browser bar.");
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) {
      notify("Open browser menu → 'Install Barnali CRM' or 'Add to Home Screen' to launch without a search bar.");
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice?.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  // Form State
  const [shopName, setShopName] = useState("");
  const [shopPhone, setShopPhone] = useState("");
  const [shopAddress, setShopAddress] = useState("");
  const [bufferDays, setBufferDays] = useState("1");
  const [lateFeePercent, setLateFeePercent] = useState("15");
  const [includedDays, setIncludedDays] = useState("3");
  const [extraDayPercent, setExtraDayPercent] = useState("20");
  // 0 is a valid percentage: only an empty / invalid box falls back to the default
  const pct = (v: string, fallback: number) => {
    const n = Math.round(Number(v));
    return v.trim() !== "" && Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : fallback;
  };
  const [defaultCareVendor, setDefaultCareVendor] = useState("");
  const [shopLogo, setShopLogo] = useState("");
  const [savedLogo, setSavedLogo] = useState("");
  const [logoError, setLogoError] = useState("");
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [stg, sync] = await Promise.all([
        settingsApi.get(true),
        isAdmin ? syncApi.getStatus().catch(() => null) : Promise.resolve(null), // owner-only endpoint
      ]);
      setSettings(stg);
      setSyncStatus(sync);

      setShopName(stg.shopName || "Barnali Fashion");
      setShopPhone(stg.shopPhone || "+91 7978256488");
      setShopAddress(
        stg.shopAddress ||
          "In front of LIC Office, near Keshariya Restaurant, Bargarh Road, Bargarh, Odisha 768028"
      );
      setBufferDays(String(stg.bufferDays ?? 1));
      setLateFeePercent(String(stg.lateFeePercent ?? 15));
      setIncludedDays(String(stg.includedDays ?? 3));
      setExtraDayPercent(String(stg.extraDayPercent ?? 20));
      setDefaultCareVendor(stg.defaultCareVendor || "Royal Dry Cleaners, Bargarh");
      setShopLogo(stg.shopLogo || "");
      setSavedLogo(stg.shopLogo || "");
      emitSettingsUpdated(stg);
    } catch (err) {
      console.error("Failed to load settings:", err);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleLogoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLogoError("");

    const lower = file.name.toLowerCase();
    const validExt = /\.(png|jpe?g|webp|svg)$/.test(lower);
    if (!ALLOWED_LOGO_TYPES.has(file.type) && !validExt) {
      setLogoError("Please choose a PNG, JPG, JPEG, WEBP, or SVG file.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError("Logo file must be 2 MB or smaller.");
      return;
    }

    try {
      if (file.type === "image/svg+xml" || lower.endsWith(".svg")) {
        const text = await file.text();
        if (!/<svg[\s>]/i.test(text)) {
          setLogoError("Invalid SVG file.");
          return;
        }
        if (/<script\b|\bon[a-z]+\s*=/i.test(text)) {
          setLogoError("SVG scripts and inline event handlers are not allowed.");
          return;
        }
        const dataUrl = await readFileAsDataUrl(file);
        if (dataUrl.length > 115_000) {
          setLogoError("SVG logo is too large (max ~85 KB). Please simplify or export as PNG.");
          return;
        }
        setShopLogo(dataUrl);
      } else {
        const compressed = await compressRasterLogo(file);
        if (compressed.length > 115_000) {
          setLogoError("Compressed logo is still too large. Please try a simpler image.");
          return;
        }
        setShopLogo(compressed);
      }
    } catch (err) {
      setLogoError(errMsg(err, "Failed to process the selected logo."));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await settingsApi.update({
        shopName: shopName.trim(),
        shopPhone: shopPhone.trim(),
        shopAddress: shopAddress.trim(),
        lateFeePercent: pct(lateFeePercent, 15),
        includedDays: Math.min(30, Math.max(1, Math.round(Number(includedDays)) || 3)),
        extraDayPercent: pct(extraDayPercent, 20),
        defaultCareVendor: defaultCareVendor.trim(),
        shopLogo,
      });
      setSettings(updated);
      setShopLogo(updated.shopLogo || "");
      setSavedLogo(updated.shopLogo || "");
      emitSettingsUpdated(updated);
      notify("Business parameters and store configuration saved successfully!");
    } catch (err) {
      notify(errMsg(err, "Failed to save settings"));
    } finally {
      setSaving(false);
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const res = await syncApi.syncNow();
      notify(`Google Sheets sync finished! ${res.tabs} tabs updated (${res.rows} rows).`);
      const sync = await syncApi.getStatus();
      setSyncStatus(sync);
    } catch (err) {
      notify(errMsg(err, "Google Sheets sync failed. Check server logs or Google credentials."));
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-line-soft p-12 text-center text-xs text-ink-soft">
        <Loader2 className="w-6 h-6 animate-spin text-plum mx-auto mb-2" />
        Loading system configuration &amp; sync status...
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-gold-dark font-semibold uppercase tracking-wider mb-1">
            <Settings className="w-4 h-4 text-plum" />
            <span>Operational Parameters &amp; Configuration</span>
          </div>
          <h1 className="text-2xl page-title">Business Settings</h1>
          <p className="text-xs text-ink-soft mt-0.5">
            Manage store location profile, buffer turnaround days, late fee policies, and Google Sheets sync.
          </p>
        </div>
        <div className="sm:w-48 shrink-0">
          <ThemeToggle variant="pill" />
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Business Logo & Brand Identity */}
        <div className="surface p-6 space-y-4">
          <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-accent" />
              <span>Business Logo &amp; Brand Identity</span>
            </div>
            {shopLogo !== savedLogo && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 [html[data-theme='dark']_&]:bg-[#DB9561]/14 [html[data-theme='dark']_&]:text-[#E6C7A8] [html[data-theme='dark']_&]:border-[#DB9561]/28">
                Unsaved preview
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="flex items-center gap-4">
              <BrandMark variant="preview" size="lg" srcOverride={shopLogo} />
              <div className="space-y-1">
                <div className="font-semibold text-ink">
                  {shopLogo ? "Custom Boutique Logo" : "Default BF Monogram"}
                </div>
                <p className="text-[11px] text-ink-soft max-w-xs leading-relaxed">
                  Appears in the sidebar brand header, top navigation bar, and sign-in screen. Accepts PNG, JPG, WEBP, or SVG up to 2 MB.
                </p>
              </div>
            </div>

            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2.5 sm:ml-auto">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary inline-flex items-center gap-2 px-3.5 py-2 rounded-xl transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-accent" />
                  <span>{shopLogo ? "Change Logo" : "Upload Logo"}</span>
                </button>
                <button
                  type="button"
                  disabled={!shopLogo}
                  onClick={() => {
                    setLogoError("");
                    setShopLogo("");
                  }}
                  className="btn-danger inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Default (BF)</span>
                </button>
              </div>
            )}
          </div>

          {logoError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{logoError}</span>
            </div>
          )}
        </div>

        {/* Store Location Profile */}
        <div className="surface p-6 space-y-4">
          <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft flex items-center gap-2">
            <Building2 className="w-4 h-4 text-gold" />
            <span>Store Profile &amp; Invoice Header</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                Store Trade Name *
              </label>
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                Official Phone / WhatsApp *
              </label>
              <input
                type="tel" inputMode="tel"
                required
                value={shopPhone}
                onChange={(e) => setShopPhone(e.target.value)}
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
              Store Physical Address *
            </label>
            <input
              type="text"
              required
              value={shopAddress}
              onChange={(e) => setShopAddress(e.target.value)}
              className="w-full p-2.5 bg-ivory border border-line rounded-xl"
            />
          </div>
        </div>

        {/* Rental Business Policy Parameters */}
        <div className="bg-white rounded-2xl border border-line-soft p-6 shadow-xs space-y-4">
          <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft flex items-center gap-2">
            <Clock className="w-4 h-4 text-gold" />
            <span>Rental Policies &amp; Cleaning Quarantine Buffers</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4 pb-4 border-b border-line">
            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                Starting Value: Days Covered by Rent
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={includedDays}
                  onChange={(e) => setIncludedDays(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-bold font-mono"
                />
                <span className="text-ink-soft font-semibold">Days</span>
              </div>
              <div className="text-[10px] text-mute mt-1">Only the starting value in a new quote. Staff can write a different number in every booking (1 to 30 days).</div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                Starting Value: Extra Day Charge
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={extraDayPercent}
                  onChange={(e) => setExtraDayPercent(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-bold font-mono"
                />
                <span className="text-ink-soft font-semibold">%</span>
              </div>
              <div className="text-[10px] text-mute mt-1">Each extra day costs this % of the rent at the start. Staff can change it in every booking.</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                Post-Return Cleaning Buffer
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="7"
                  value={bufferDays}
                  onChange={(e) => setBufferDays(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-bold font-mono"
                />
                <span className="text-ink-soft font-semibold">Days</span>
              </div>
              <div className="text-[10px] text-mute mt-1">Automatic conflict protection window</div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                Late Fee Rate (% / day)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={lateFeePercent}
                  onChange={(e) => setLateFeePercent(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-bold font-mono text-rose-700"
                />
                <span className="text-ink-soft font-semibold">%</span>
              </div>
              <div className="text-[10px] text-mute mt-1">% of rental tariff charged per overdue day</div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                Default Care Vendor
              </label>
              <input
                type="text"
                value={defaultCareVendor}
                onChange={(e) => setDefaultCareVendor(e.target.value)}
                placeholder="e.g. Royal Dry Cleaners"
                className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium"
              />
              <div className="text-[10px] text-mute mt-1">Primary dry cleaning partner</div>
            </div>
          </div>

          {isAdmin && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="btn-primary disabled:opacity-50 px-6 py-2.5 rounded-xl transition-colors flex items-center gap-2 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Save Configuration</span>
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Passwords and logins */}
      <ChangePasswordCard />
      <ChangeUsernameCard />
      {isAdmin && <UserAccountsPanel />}

      {/* Master Delete Code */}
      {isAdmin && (
        <form onSubmit={handleSaveMasterCode} className="surface p-6 space-y-3">
          <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft flex items-center justify-between">
            <span>Master Delete Code</span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${settings?.masterCodeSet ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
              {settings?.masterCodeSet ? "SET" : "NOT SET"}
            </span>
          </div>
          <p className="text-xs text-ink-soft">
            A secret 4-digit code that only the owner knows. It is asked every time a booking, customer, costume or expense is deleted
            permanently. Without it nothing can be deleted for good. 5 wrong tries lock it for 15 minutes.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">{settings?.masterCodeSet ? "New 4-digit code" : "4-digit code"}</label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={mcCode}
                onChange={(e) => setMcCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
                className="w-full min-h-11 p-2.5 bg-ivory border border-line rounded-xl font-bold font-mono tracking-[0.4em] text-center"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">Your login password (to confirm)</label>
              <input
                type="password"
                autoComplete="current-password"
                value={mcPassword}
                onChange={(e) => setMcPassword(e.target.value)}
                className="w-full min-h-11 p-2.5 bg-ivory border border-line rounded-xl"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={mcSaving}
            className="px-4 min-h-11 bg-plum hover:bg-plum-dark text-white text-xs font-bold rounded-xl disabled:opacity-60 cursor-pointer"
          >
            {mcSaving ? "Saving..." : settings?.masterCodeSet ? "Change code" : "Set code"}
          </button>
        </form>
      )}

      {/* Google Sheets Sync & Disaster Recovery */}
      {isAdmin && (
      <div className="surface p-6 space-y-4">
        <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-700 [html[data-theme='dark']_&]:text-[#8FC0A3]" />
            <span>Google Sheets Mirror &amp; Backup Sync</span>
          </div>
          <span
            className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-full border ${
              syncStatus?.configured
                ? "bg-emerald-50 text-emerald-800 border-emerald-200 [html[data-theme='dark']_&]:bg-[#8FC0A3]/14 [html[data-theme='dark']_&]:text-[#8FC0A3] [html[data-theme='dark']_&]:border-[#8FC0A3]/25"
                : "bg-amber-50 text-amber-800 border-amber-200 [html[data-theme='dark']_&]:bg-[#DB9561]/14 [html[data-theme='dark']_&]:text-[#E6C7A8] [html[data-theme='dark']_&]:border-[#DB9561]/28"
            }`}
          >
            {syncStatus?.configured ? "CONFIGURED (Nightly 23:30 IST)" : "NOT CONFIGURED"}
          </span>
        </div>

        <p className="text-ink-soft leading-relaxed">
          The CRM automatically maintains an off-site readable replica of all business records in Google Sheets across 6 dedicated tabs (Garments, Customers, Bookings, Care, Cash, Expenses).
        </p>

        {syncStatus && (
          <div className="p-3 bg-gold-soft rounded-xl border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-[11px] text-ink-soft">
                Last Sync: <strong>{syncStatus.lastSyncAt ? formatDate(syncStatus.lastSyncAt) : "Never"}</strong>
              </div>
              {syncStatus.lastMessage && (
                <div className="text-[10px] text-ink-soft mt-0.5">{syncStatus.lastMessage}</div>
              )}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={syncing}
                className="btn-sync disabled:opacity-50 px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                {syncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Sync to Google Sheets Now</span>
              </button>
            )}
          </div>
        )}
      </div>
      )}

      {/* App Store: Dedicated Studio App (No Browser Search Bar) */}
      <div className="surface p-6 space-y-4">
        <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AppWindow className="w-4 h-4 text-accent" />
            <span>App Store — Dedicated Studio App</span>
          </div>
          <span
            className={`font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full border self-start sm:self-auto ${
              isStandalone
                ? "bg-emerald-50 text-emerald-800 border-emerald-200 [html[data-theme='dark']_&]:bg-emerald-500/15 [html[data-theme='dark']_&]:text-emerald-300 [html[data-theme='dark']_&]:border-emerald-500/30"
                : "bg-accent-soft text-accent border-accent-border"
            }`}
          >
            {isStandalone ? "RUNNING IN APP MODE" : "STANDALONE · NO SEARCH BAR"}
          </span>
        </div>

        <p className="text-ink-soft leading-relaxed">
          Install <strong>Barnali CRM</strong> as a dedicated studio app on Mobile, Tablet, or Desktop. It opens in its own full-height window with <strong>no browser address or search bar</strong>.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-4 bg-subtle rounded-2xl border border-line space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-ink font-bold text-xs">
                <span className="w-8 h-8 rounded-xl bg-accent-soft text-accent border border-accent-border flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </span>
                <span>Mobile App</span>
              </div>
              <p className="text-[11px] text-ink-soft leading-relaxed">
                <strong>Android (Chrome):</strong> Tap Install below or <span className="font-semibold text-ink">⋮ → Install app</span>.<br />
                <strong>iPhone (Safari):</strong> Tap <span className="font-semibold text-ink">Share → Add to Home Screen</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={handleInstallApp}
              disabled={isStandalone}
              className="btn-primary w-full py-2 px-3 rounded-xl text-[11px] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isStandalone ? "Installed on Device" : "Install Mobile App"}</span>
            </button>
          </div>

          <div className="p-4 bg-subtle rounded-2xl border border-line space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-ink font-bold text-xs">
                <span className="w-8 h-8 rounded-xl bg-accent-soft text-accent border border-accent-border flex items-center justify-center shrink-0">
                  <Tablet className="w-4 h-4" />
                </span>
                <span>Tablet App</span>
              </div>
              <p className="text-[11px] text-ink-soft leading-relaxed">
                <strong>iPad / Android Tab:</strong> Install to Home Screen for full-screen counter &amp; trial-room mode without browser tabs or URL bar.
              </p>
            </div>
            <button
              type="button"
              onClick={handleInstallApp}
              disabled={isStandalone}
              className="btn-secondary w-full py-2 px-3 rounded-xl text-[11px] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isStandalone ? "Installed on Tablet" : "Install Tablet App"}</span>
            </button>
          </div>

          <div className="p-4 bg-subtle rounded-2xl border border-line space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-ink font-bold text-xs">
                <span className="w-8 h-8 rounded-xl bg-accent-soft text-accent border border-accent-border flex items-center justify-center shrink-0">
                  <Monitor className="w-4 h-4" />
                </span>
                <span>Desktop App</span>
              </div>
              <p className="text-[11px] text-ink-soft leading-relaxed">
                <strong>Windows / Mac (Chrome or Edge):</strong> Click Install below or the <span className="font-semibold text-ink">⊕ Install</span> icon in the address bar to pin as a standalone desktop window.
              </p>
            </div>
            <button
              type="button"
              onClick={handleInstallApp}
              disabled={isStandalone}
              className="btn-secondary w-full py-2 px-3 rounded-xl text-[11px] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isStandalone ? "Installed on Desktop" : "Install Desktop App"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Database & Infrastructure Specifications */}
      <div className="surface p-6 space-y-3">
        <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft flex items-center gap-2">
          <Database className="w-4 h-4 text-accent" />
          <span>Cloud Infrastructure &amp; Architecture</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
          <div className="p-3 bg-subtle rounded-xl border border-line">
            <div className="text-mute font-semibold uppercase text-[9px]">Primary Database</div>
            <div className="font-bold text-ink mt-0.5">Turso Edge SQLite</div>
            <div className="text-ink-soft text-[10px]">Region: AWS Mumbai (bom1)</div>
          </div>

          <div className="p-3 bg-subtle rounded-xl border border-line">
            <div className="text-mute font-semibold uppercase text-[9px]">Application Runtime</div>
            <div className="font-bold text-ink mt-0.5">Next.js 16 (Node.js)</div>
            <div className="text-ink-soft text-[10px]">Managed Cloud Runtime</div>
          </div>

          <div className="p-3 bg-subtle rounded-xl border border-line">
            <div className="text-mute font-semibold uppercase text-[9px]">Concurrency Protection</div>
            <div className="font-bold text-ink mt-0.5">SQL Trigger Locks</div>
            <div className="text-ink-soft text-[10px]">Zero double booking guarantee</div>
          </div>
        </div>
      </div>
    </div>
  );
}
