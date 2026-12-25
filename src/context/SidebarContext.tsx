"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";

export interface SidebarBookingSelection {
  items: { id: string; sku: string; name: string; rentalPrice: number }[];
  baseRent: number;
  baseDeposit: number;
  onRemove: (id: string) => void;
  onNext: () => void;
}

interface SidebarContextType {
  isCollapsed: boolean;
  toggleSidebar: () => void;
  setCollapsed: (collapsed: boolean) => void;
  bookingSelection: SidebarBookingSelection | null;
  setBookingSelection: (sel: SidebarBookingSelection | null) => void;
}

const SidebarContext = createContext<SidebarContextType>({
  isCollapsed: false,
  toggleSidebar: () => {},
  setCollapsed: () => {},
  bookingSelection: null,
  setBookingSelection: () => {},
});

/** Keep in sync with the pre-paint script in src/app/layout.tsx. */
export const SIDEBAR_STORAGE_KEY = "bf_sidebar_collapsed";
const CHANGE_EVENT = "bf-sidebar-change";
/** Compact laptops default to the slim rail until the user picks a side. */
const COMPACT_QUERY = "(min-width: 1024px) and (max-width: 1279.98px)";

/**
 * Single source of truth: saved choice if there is one, otherwise the viewport default.
 * Read live from the browser (not copied into React state), so refresh, resize and other tabs can never disagree.
 */
function read(): boolean {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
  } catch {
    // storage blocked: fall through to the viewport default
  }
  return saved !== null ? saved === "true" : window.matchMedia(COMPACT_QUERY).matches;
}

/** The layout CSS reads --sidebar-w from this attribute, so width and content offset always change together. */
function applyAttribute() {
  document.documentElement.dataset.sidebar = read() ? "collapsed" : "expanded";
}

function subscribe(onChange: () => void) {
  const handler = () => {
    applyAttribute();
    onChange();
  };
  const mq = window.matchMedia(COMPACT_QUERY);
  window.addEventListener("storage", handler);
  window.addEventListener(CHANGE_EVENT, handler);
  mq.addEventListener("change", handler);
  applyAttribute();
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(CHANGE_EVENT, handler);
    mq.removeEventListener("change", handler);
  };
}

function write(value: boolean) {
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(value));
  } catch {
    // storage blocked: the change still applies for this page view via the event below
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  // server snapshot is "expanded"; the pre-paint script has already set the right width, so no layout jump
  const isCollapsed = useSyncExternalStore(subscribe, read, () => false);
  const [bookingSelection, setBookingSelection] = useState<SidebarBookingSelection | null>(null);

  const setCollapsed = useCallback((val: boolean) => write(val), []);
  const toggleSidebar = useCallback(() => write(!read()), []);

  // Keyboard shortcut: Ctrl+B or Cmd+B to toggle sidebar rail
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSidebar]);

  const value = useMemo(
    () => ({ isCollapsed, toggleSidebar, setCollapsed, bookingSelection, setBookingSelection }),
    [isCollapsed, toggleSidebar, setCollapsed, bookingSelection]
  );
  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSidebar() {
  return useContext(SidebarContext);
}
