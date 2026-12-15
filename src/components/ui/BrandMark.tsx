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

  const fallbackHeight =
    size === "lg"
      ? "h-12 max-w-[200px]"
      : size === "md"
      ? "h-6 max-w-[140px]"
      : variant === "header"
      ? "h-4 max-w-[115px]"
      : "h-5 max-w-[130px]";

  return (
    <div className={cn(fallbackHeight, "flex items-center justify-center shrink-0", className)}>
      <img
        src="/brand/barnali-wordmark.png"
        alt="Barnali Fashion"
        className="h-full w-auto max-w-full object-contain [html[data-theme='dark']_&]:brightness-0 [html[data-theme='dark']_&]:invert"
      />
    </div>
  );
}
