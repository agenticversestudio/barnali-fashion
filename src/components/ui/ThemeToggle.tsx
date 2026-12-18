"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  variant?: "icon" | "pill";
  className?: string;
}

export function ThemeToggle({ variant = "icon", className }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? "Switch to Daylight mode" : "Switch to Moonlight mode"}
        title={isDark ? "Switch to Daylight mode" : "Switch to Moonlight mode"}
        className={cn(
          "flex items-center justify-between gap-2 w-full px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer",
          "bg-subtle hover:bg-subtle-hover border-line text-ink-soft",
          className
        )}
      >
        <span className="flex items-center gap-2 min-w-0">
          {isDark ? (
            <Sun className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-[#0B5CFF] shrink-0" />
          )}
          <span className="truncate">{isDark ? "Moonlight" : "Daylight"}</span>
        </span>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface border border-line text-mute shrink-0">
          Switch
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to Daylight mode" : "Switch to Moonlight mode"}
      title={isDark ? "Switch to Daylight mode" : "Switch to Moonlight mode"}
      className={cn(
        "w-10 h-10 rounded-full bg-surface hover:bg-subtle border border-line text-ink-soft flex items-center justify-center shadow-xs transition-all cursor-pointer shrink-0",
        className
      )}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#DB9561]" />
      ) : (
        <Moon className="w-4 h-4" />
      )}
    </button>
  );
}
