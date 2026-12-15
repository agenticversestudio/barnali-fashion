"use client";

import React, { useEffect, useState } from "react";
import { settingsApi } from "@/lib/api";
import type { SettingsDto } from "@/types/api";
import { cn } from "@/lib/utils";

const SHOP_LOGO_STORAGE_KEY = "bf_shop_logo_cache";
const SETTINGS_UPDATED_EVENT = "bf-settings-updated";

let memoryLogo: string | null = null;
let inflightLogoFetch: Promise<string> | null = null;

function writeLogoCache(logo: string) {
  memoryLogo = logo;
  if (typeof window !== "undefined") {
    try {
      if (logo) window.localStorage.setItem(SHOP_LOGO_STORAGE_KEY, logo);
      else window.localStorage.removeItem(SHOP_LOGO_STORAGE_KEY);
    } catch {
      // ignore storage quota / private mode errors
    }
  }
}

function readLogoCache(): string {
  if (memoryLogo !== null) return memoryLogo;
  if (typeof window !== "undefined") {
    try {
      const cached = window.localStorage.getItem(SHOP_LOGO_STORAGE_KEY) || "";
      memoryLogo = cached;
      return cached;
    } catch {
      return "";
    }
  }
  return "";
}

async function fetchShopLogo(): Promise<string> {
  if (!inflightLogoFetch) {
    inflightLogoFetch = settingsApi
      .get()
      .then((s) => {
        const logo = s.shopLogo || "";
        writeLogoCache(logo);
        return logo;
      })
      .catch(() => readLogoCache())
      .finally(() => {
        inflightLogoFetch = null;
      });
  }
  return inflightLogoFetch;
}

export function emitSettingsUpdated(settings: SettingsDto) {
  const logo = settings.shopLogo || "";
  writeLogoCache(logo);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SETTINGS_UPDATED_EVENT, { detail: { shopLogo: logo } }));
  }
}

interface BrandMarkProps {
  variant?: "sidebar" | "header" | "login" | "preview";
  size?: "sm" | "md" | "lg";
  srcOverride?: string | null;
  fetchOnMount?: boolean;
  className?: string;
}

export function BrandMark({
  variant = "sidebar",
  size = "sm",
  srcOverride,
  fetchOnMount = true,
  className,
}: BrandMarkProps) {
  const [logoSrc, setLogoSrc] = useState<string>(() => (srcOverride !== undefined ? srcOverride || "" : ""));
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (srcOverride !== undefined) {
      setLogoSrc(srcOverride || "");
      setImgError(false);
      return;
    }

    const cached = readLogoCache();
    if (cached) {
      setLogoSrc(cached);
    }

    if (fetchOnMount) {
      let active = true;
      fetchShopLogo().then((logo) => {
        if (active) {
          setLogoSrc(logo);
          setImgError(false);
        }
      });
      return () => {
        active = false;
      };
    }
  }, [srcOverride, fetchOnMount]);

  useEffect(() => {
    if (srcOverride !== undefined || typeof window === "undefined") return;
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<{ shopLogo?: string }>).detail;
      setLogoSrc(detail?.shopLogo || "");
      setImgError(false);
    };
    window.addEventListener(SETTINGS_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(SETTINGS_UPDATED_EVENT, onUpdate);
  }, [srcOverride]);

  const sizeClass =
    size === "lg"
      ? "w-20 h-20 rounded-2xl"
      : size === "md"
      ? "w-10 h-10 rounded-xl"
      : variant === "header"
      ? "w-8 h-8 rounded-lg"
      : "w-9 h-9 rounded-xl";

  if (logoSrc && !imgError) {
    const imgHeightClass =
      size === "lg"
        ? "h-16 max-w-[180px]"
        : size === "md"
        ? "h-10 max-w-[120px]"
        : variant === "header"
        ? "h-8 max-w-[96px]"
        : "h-9 max-w-[110px]";
    return (
      <div
        className={cn(
          imgHeightClass,
          "flex items-center justify-center shrink-0",
          className
        )}
      >
        <img
          src={logoSrc}
          alt="Barnali Fashion logo"
          onError={() => setImgError(true)}
          className="h-full w-auto max-w-full object-contain"
        />
      </div>
    );
  }

  if (variant === "header") {
    return (
      <div
        className={cn(
          sizeClass,
          "bg-[#9F1239] text-[#FDE68A] [html[data-theme='dark']_&]:bg-[#241E1B] [html[data-theme='dark']_&]:text-[#DB9561] [html[data-theme='dark']_&]:ring-[rgba(219,149,97,0.3)] flex items-center justify-center font-display font-bold text-xs shrink-0 ring-1 ring-gold/40 shadow-xs",
          className
        )}
      >
        BF
      </div>
    );
  }

  if (variant === "login") {
    return (
      <div
        className={cn(
          sizeClass,
          "bg-gradient-to-br from-[#BE123C] to-[#881337] text-amber-200 font-serif font-bold flex items-center justify-center text-sm shadow-sm shadow-[#BE123C]/20 border border-[#BE123C]/30 shrink-0",
          className
        )}
      >
        BF
      </div>
    );
  }

  const textSize = size === "lg" ? "text-2xl" : size === "md" ? "text-xs" : "text-sm";

  return (
    <div
      className={cn(
        sizeClass,
        "bg-gradient-to-br from-[#BE123C] to-[#881337] text-amber-200 flex items-center justify-center font-serif font-bold tracking-wider shadow-xs shrink-0",
        textSize,
        className
      )}
    >
      BF
    </div>
  );
}
